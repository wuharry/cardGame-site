// 從指定的 Godot 專案匯入真實素材；不下載 LFS，也不改動遊戲資源。
// 用法：node scripts/import-assets.mjs <game-path> [--cards-only] [--screens-dir <capture-directory>] [--guide-dir <capture-directory>]
//       [--video-dir <capture-directory> --ffmpeg <ffmpeg-executable>]
import sharp from "sharp";
import { mkdir, mkdtemp, readFile, rm, writeFile, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(SITE, "public/media");
const CARD_ART = [
  "knight", "treant_guardian", "necromancer", "catfolk_rogue",
  "gargoyle_sentinel", "harpy_hunter", "pirate_captain", "mushroom_mage",
  "ratfolk_plague_doctor", "dwarf_smith", "lizard_warrior", "wandering_bard",
  "arcana_fireblast", "arcana_frost_shackles", "arcana_star_tempest",
  "quick_void_rebuke", "quick_reversal_edict", "equip_mithril_plate",
  "ward_thorn_sigil", "ward_blast_sigil", "frost_witch", "armored_axeman",
  "domain_fairy_forest",
];

// New captures are explicit; an ordinary card sync must never restore legacy screenshots.
const SCREEN_SLUGS = ["hero-battlefield", "arena-forest", "arena-caverns", "arena-frostlands", "main-menu", "town"];
// 新手指南的實機算繪（scripts/capture-guide-media.gd）：六種卡型的正式卡面、卡背、骰盤。
const GUIDE_FACES = ["knight", "equip_mithril_plate", "ward_thorn_sigil",
  "arcana_fireblast", "quick_void_rebuke", "domain_fairy_forest"];
const GUIDE_SLUGS = [...GUIDE_FACES.map((id) => "face-" + id), "card-back", "dice-six"];
// 指南「行動與魔力」用的實機 HUD：從同一次 hero-battlefield 擷取（1920×1080）裁出手牌、魔力表與結束回合鈕。
// HUD 版面改動時先看裁切結果再匯入。
const HUD_CROP = { slug: "hud-hand-mana", from: "hero-battlefield", left: 380, top: 560, width: 1540, height: 520 };
// 首頁主視覺短片（scripts/capture-hero-video.gd）：逐格 PNG 由 ffmpeg 編成 WebM（VP9）與 MP4（H.264）後備，
// 第一格另存 poster。最後 FADE 秒淡回第一格，循環時不跳格；除此之外不剪接、不調色。
const VIDEO = { slug: "hero-battle", width: 1280, height: 720, fps: 30, minSeconds: 6, maxSeconds: 8, fadeSeconds: 0.5 };

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

/** 不透明像素的外框；卡面與卡背用同一個框裁掉透明留白，排在一起時大小一致。 */
async function alphaBounds(buffer) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = info.width, top = info.height, right = -1, bottom = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * info.channels + 3] === 0) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) throw new Error("指南卡面是全透明圖片");
  return { left, top, right, bottom };
}

async function main() {
  const args = process.argv.slice(2);
  if (!args[0] || args[0].startsWith("--")) {
    throw new Error("請指定 Godot 專案路徑：node scripts/import-assets.mjs <game-path> [--cards-only] [--menu <screenshot>]");
  }
  const game = path.resolve(args[0]);
  let cardsOnly = false;
  let menuPath;
  let cavernsPath;
  let screensDirectory;
  let guideDirectory;
  let videoDirectory;
  let ffmpeg;
  for (let index = 1; index < args.length; index++) {
    if (args[index] === "--cards-only") cardsOnly = true;
    else if (args[index] === "--menu" && args[index + 1] && !args[index + 1].startsWith("--")) {
      menuPath = path.resolve(args[++index]);
    } else if (args[index] === "--caverns" && args[index + 1] && !args[index + 1].startsWith("--")) {
      cavernsPath = path.resolve(args[++index]);
    } else if (args[index] === "--screens-dir" && args[index + 1] && !args[index + 1].startsWith("--")) {
      screensDirectory = path.resolve(args[++index]);
    } else if (args[index] === "--guide-dir" && args[index + 1] && !args[index + 1].startsWith("--")) {
      guideDirectory = path.resolve(args[++index]);
    } else if (args[index] === "--video-dir" && args[index + 1] && !args[index + 1].startsWith("--")) {
      videoDirectory = path.resolve(args[++index]);
    } else if (args[index] === "--ffmpeg" && args[index + 1] && !args[index + 1].startsWith("--")) {
      ffmpeg = path.resolve(args[++index]);
    } else throw new Error("未知或不完整的參數：" + args[index]);
  }
  if (!(await stat(path.join(game, "project.godot")).catch(() => null))?.isFile()) {
    throw new Error("找不到 project.godot，請確認遊戲來源路徑：" + game);
  }
  const project = await readFile(path.join(game, "project.godot"), "utf8");
  const release = await readFile(path.join(game, "src/release/release_info.gd"), "utf8").catch(() => "");
  const sourceVersion = release.match(/^const VERSION := "([^"]+)"/m)?.[1]
    ?? project.match(/^config\/version="([^"]+)"/m)?.[1] ?? "未標記版本";
  if ((screensDirectory || guideDirectory || videoDirectory) && (cardsOnly || menuPath || cavernsPath)) {
    throw new Error("--screens-dir、--guide-dir、--video-dir 不可與 --cards-only、--menu 或 --caverns 同時使用");
  }
  if (Boolean(videoDirectory) !== Boolean(ffmpeg)) {
    throw new Error("--video-dir 與 --ffmpeg 要一起指定（ffmpeg 不在 PATH 時給完整路徑）");
  }

  let commonGitDir;
  async function gameImage(relativePath) {
    const source = path.resolve(game, relativePath);
    const relative = path.relative(game, source);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error("圖片來源超出遊戲專案：" + relativePath);
    }
    const buffer = await readFile(source).catch(() => {
      throw new Error("缺少圖片來源：" + source);
    });
    const header = buffer.subarray(0, 256).toString("utf8");
    if (!header.startsWith("version https://git-lfs.github.com/spec/v1")) return buffer;

    const oid = header.match(/^oid sha256:([a-f0-9]{64})$/m)?.[1];
    const size = Number(header.match(/^size (\d+)$/m)?.[1]);
    if (!oid || !Number.isSafeInteger(size)) {
      throw new Error("無效的 Git LFS pointer：" + source);
    }
    if (!commonGitDir) {
      try {
        const gitDir = execFileSync("git", ["rev-parse", "--git-common-dir"], {
          cwd: game, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
        }).trim();
        commonGitDir = path.resolve(game, gitDir);
      } catch {
        throw new Error("圖片尚未下載且無法取得本機 Git LFS cache：" + source);
      }
    }
    const objectPath = path.join(commonGitDir, "lfs/objects", oid.slice(0, 2), oid.slice(2, 4), oid);
    const object = await readFile(objectPath).catch(() => {
      throw new Error("圖片是 Git LFS pointer，且本機 cache 不存在：" + source +
        "。請先準備實體素材後重試；此腳本不下載。");
    });
    if (object.length !== size || sha256(object) !== oid) {
      throw new Error("Git LFS cache 的大小或 SHA256 不符：" + source);
    }
    return object;
  }

  const inputs = [];
  for (const slug of CARD_ART) {
    const resourcePath = "data/cards/" + slug + ".tres";
    const resource = await readFile(path.join(game, resourcePath), "utf8").catch(() => {
      throw new Error("缺少卡片資源：" + resourcePath);
    });
    const artId = resource.match(/^art\s*=\s*ExtResource\("([^"]+)"\)/m)?.[1];
    const artResource = [...resource.matchAll(/^\[ext_resource ([^\r\n]+)\]$/gm)]
      .map(([, properties]) => Object.fromEntries([...properties.matchAll(/(\w+)="([^"]*)"/g)]
        .map(([, key, value]) => [key, value])))
      .find((entry) => entry.id === artId && entry.type === "Texture2D");
    // R18+ loads card illustrations on demand; the path is still the real art.
    const artPath = artResource?.path ?? resource.match(/^deferred_art_path\s*=\s*"([^"]+)"/m)?.[1];
    if (!artPath?.startsWith("res://")) {
      throw new Error("卡片 art 或 deferred_art_path 沒有指向可匯入的圖片：" + resourcePath);
    }
    const source = artPath.slice("res://".length);
    inputs.push({ kind: "cards", slug, source, resource: resourcePath, sourceVersion, buffer: await gameImage(source) });
  }
  if (screensDirectory) {
    const capture = JSON.parse(await readFile(path.join(screensDirectory, "capture-manifest.json"), "utf8"));
    if (capture.sourceVersion !== sourceVersion || !/^[a-f0-9]{8,40}$/.test(capture.sourceCommit)
        || !/^\d{4}-\d{2}-\d{2}$/.test(capture.capturedOn)
        || capture.captures.length !== SCREEN_SLUGS.length) {
      throw new Error("擷取清單的版本、來源 commit、日期或圖片數不符");
    }
    for (const slug of SCREEN_SLUGS) {
      const matches = capture.captures.filter((item) => item.slug === slug);
      if (matches.length !== 1 || matches[0].source !== slug + ".png") {
        throw new Error("擷取清單缺少、重複或使用非預期的圖片路徑：" + slug);
      }
      const file = path.join(screensDirectory, matches[0].source);
      inputs.push({
        kind: "screens", slug, source: slug + ".png",
        sourceRoot: "capture-directory", sourceVersion, sourceCommit: capture.sourceCommit,
        capturedOn: capture.capturedOn, renderer: capture.renderer, platform: capture.platform,
        note: matches[0].note, buffer: await readFile(file),
      });
    }
    const { slug: hudSlug, from, ...region } = HUD_CROP;
    const hud = inputs.find((input) => input.kind === "screens" && input.slug === from);
    const size = await sharp(hud.buffer).metadata();
    if (size.width !== 1920 || size.height !== 1080) throw new Error("HUD 裁切需要 1920×1080 的 " + from);
    inputs.push({
      ...hud, kind: "guide", slug: hudSlug, region,
      note: "從同一張 " + from + " 擷取裁出手牌、魔力表與結束回合鈕；未後製。",
    });
  }
  if (guideDirectory) {
    const capture = JSON.parse(await readFile(path.join(guideDirectory, "guide-manifest.json"), "utf8"));
    if (capture.sourceVersion !== sourceVersion || !/^[a-f0-9]{8,40}$/.test(capture.sourceCommit)
        || !/^\d{4}-\d{2}-\d{2}$/.test(capture.capturedOn)
        || capture.errors?.length || capture.captures.length !== GUIDE_SLUGS.length) {
      throw new Error("指南擷取清單的版本、來源 commit、日期、錯誤或圖片數不符");
    }
    for (const slug of GUIDE_SLUGS) {
      const matches = capture.captures.filter((item) => item.slug === slug);
      if (matches.length !== 1 || matches[0].source !== slug + ".png") {
        throw new Error("指南擷取清單缺少、重複或使用非預期的圖片路徑：" + slug);
      }
      const { slug: _slug, source: _source, note, ...card } = matches[0];
      void _slug; void _source;
      inputs.push({
        kind: "guide", slug, source: slug + ".png",
        sourceRoot: "capture-directory", sourceVersion, sourceCommit: capture.sourceCommit,
        capturedOn: capture.capturedOn, renderer: capture.renderer, platform: capture.platform,
        note, ...card, buffer: await readFile(path.join(guideDirectory, slug + ".png")),
      });
    }
  }
  let video;
  if (videoDirectory) {
    const capture = JSON.parse(await readFile(path.join(videoDirectory, "video-manifest.json"), "utf8"));
    const seconds = capture.frameCount / capture.fps;
    if (capture.sourceVersion !== sourceVersion || !/^[a-f0-9]{8,40}$/.test(capture.sourceCommit)
        || !/^\d{4}-\d{2}-\d{2}$/.test(capture.capturedOn) || capture.errors?.length
        || capture.fps !== VIDEO.fps || !Number.isInteger(capture.frameCount)
        || seconds < VIDEO.minSeconds || seconds > VIDEO.maxSeconds
        || capture.framePattern !== "frame-%04d.png" || capture.posterFrame !== 0) {
      throw new Error("短片擷取清單的版本、來源 commit、日期、錯誤、影格率或長度不符");
    }
    // 先核對每一格都在，並把所有影格的雜湊串成一個來源指紋。
    const frameHashes = createHash("sha256");
    for (let frame = 0; frame < capture.frameCount; frame++) {
      const name = "frame-" + String(frame).padStart(4, "0") + ".png";
      const buffer = await readFile(path.join(videoDirectory, name)).catch(() => {
        throw new Error("短片缺少影格：" + name);
      });
      const size = await sharp(buffer).metadata();
      if (size.width !== capture.width || size.height !== capture.height) {
        throw new Error("短片影格尺寸不一致：" + name);
      }
      frameHashes.update(sha256(buffer) + "\n");
    }
    video = { capture, seconds, framesSha256: frameHashes.digest("hex") };
  }
  if (menuPath) {
    inputs.push({
      kind: "screens", slug: "main-menu", sourceVersion,
      source: path.relative(path.dirname(game), menuPath).replaceAll(path.sep, "/"),
      sourceRoot: "release-package",
      note: "指定的原生主選單畫面；來源平台與封裝驗收範圍需由提供者另行確認。",
      buffer: await readFile(menuPath).catch(() => { throw new Error("缺少指定的主選單截圖：" + menuPath); }),
    });
  }
  if (cavernsPath) {
    inputs.push({
      kind: "screens", slug: "arena-caverns", sourceVersion,
      source: path.relative(path.dirname(game), cavernsPath).replaceAll(path.sep, "/"),
      sourceRoot: "release-package",
      note: "指定的原生洞窟畫面；來源平台與封裝驗收範圍需由提供者另行確認。",
      buffer: await readFile(cavernsPath).catch(() => { throw new Error("缺少指定的洞窟截圖：" + cavernsPath); }),
    });
  }

  // 指南卡面與卡背共用一個裁切框：取所有圖不透明範圍的聯集。
  const tableCards = inputs.filter((input) => input.kind === "guide"
    && (input.slug.startsWith("face-") || input.slug === "card-back"));
  let cardBox;
  for (const input of tableCards) {
    const bounds = await alphaBounds(input.buffer);
    cardBox = cardBox ? {
      left: Math.min(cardBox.left, bounds.left), top: Math.min(cardBox.top, bounds.top),
      right: Math.max(cardBox.right, bounds.right), bottom: Math.max(cardBox.bottom, bounds.bottom),
    } : bounds;
  }

  // 先確認所有來源與壓縮都成功，再覆寫既有網站素材。
  const outputs = [];
  for (const { buffer, ...input } of inputs) {
    const tableCard = tableCards.some((card) => card.slug === input.slug);
    let image = sharp(buffer);
    if (tableCard) {
      image = image.extract({ left: cardBox.left, top: cardBox.top,
        width: cardBox.right - cardBox.left + 1, height: cardBox.bottom - cardBox.top + 1 });
    } else if (input.region) {
      image = image.extract(input.region);
    }
    const width = input.kind === "cards" || input.slug === "dice-six" ? 720
      : tableCard ? 480 : input.region ? 1200 : 1920;
    const output = await image
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: input.kind === "cards" ? 82 : (input.slug === "town" ? 78 : 84) })
      .toBuffer({ resolveWithObject: true });
    outputs.push({
      ...input, data: output.data, sourceSha256: sha256(buffer),
      width: output.info.width, height: output.info.height, bytes: output.data.length,
      output: "/media/" + input.kind + "/" + input.slug + ".webp",
    });
  }

  const videoOutputs = [];
  if (video) {
    const { capture, seconds, framesSha256 } = video;
    const frames = capture.frameCount;
    const fade = Math.round(VIDEO.fadeSeconds * VIDEO.fps);
    const shared = {
      kind: "video", sourceRoot: "capture-directory", sourceVersion, sourceCommit: capture.sourceCommit,
      capturedOn: capture.capturedOn, renderer: capture.renderer, platform: capture.platform, note: capture.note,
    };
    const temporary = await mkdtemp(path.join(tmpdir(), "deckmarch-video-"));
    try {
      // 第一格重複 fade 格，與片尾交叉淡化：輸出仍是 frames 格，最後一格回到第一格。
      const graph = "[0:v]split=2[clip][head];" +
        `[head]trim=end_frame=1,loop=loop=${fade - 1}:size=1:start=0,setpts=N/FRAME_RATE/TB[first];` +
        `[clip][first]xfade=transition=fade:duration=${fade / VIDEO.fps}:offset=${(frames - fade) / VIDEO.fps},` +
        `scale=${VIDEO.width}:${VIDEO.height}:flags=lanczos,format=yuv420p[v]`;
      const input = ["-hide_banner", "-loglevel", "error", "-y", "-framerate", String(VIDEO.fps),
        "-i", path.join(videoDirectory, capture.framePattern), "-filter_complex", graph, "-map", "[v]",
        "-frames:v", String(frames), "-an", "-map_metadata", "-1", "-fflags", "+bitexact"];
      const encodings = [
        { extension: "webm", codec: "VP9", mimeType: "video/webm", args: ["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "34",
          "-deadline", "good", "-cpu-used", "1", "-row-mt", "1", "-g", String(frames), "-f", "webm"] },
        { extension: "mp4", codec: "H.264 High", mimeType: "video/mp4", args: ["-c:v", "libx264", "-preset", "veryslow",
          "-crf", "25", "-profile:v", "high", "-g", String(frames), "-movflags", "+faststart", "-f", "mp4"] },
      ];
      const ffprobe = path.join(path.dirname(ffmpeg), "ffprobe" + path.extname(ffmpeg));
      for (const encoding of encodings) {
        const file = VIDEO.slug + "." + encoding.extension;
        execFileSync(ffmpeg, [...input, ...encoding.args, path.join(temporary, file)], { stdio: ["ignore", "inherit", "inherit"] });
        // 編完再讀回來核對：格數、尺寸都要和擷取一致，否則不覆寫網站素材。
        const probe = JSON.parse(execFileSync(ffprobe, ["-v", "error", "-count_frames", "-select_streams", "v:0",
          "-show_entries", "stream=width,height,nb_read_frames", "-of", "json", path.join(temporary, file)], { encoding: "utf8" }));
        const stream = probe.streams?.[0];
        if (stream?.width !== VIDEO.width || stream?.height !== VIDEO.height || Number(stream?.nb_read_frames) !== frames) {
          throw new Error("短片編碼結果的尺寸或格數不符：" + file + " " + JSON.stringify(stream));
        }
        const data = await readFile(path.join(temporary, file));
        videoOutputs.push({
          ...shared, slug: VIDEO.slug, file, source: capture.framePattern, codec: encoding.codec, mimeType: encoding.mimeType,
          fps: VIDEO.fps, frames, durationSeconds: seconds, loopFadeSeconds: fade / VIDEO.fps, sourceSha256: framesSha256,
          width: VIDEO.width, height: VIDEO.height, bytes: data.length, data, output: "/media/video/" + file,
        });
      }
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
    const first = await readFile(path.join(videoDirectory, "frame-0000.png"));
    const poster = await sharp(first).resize({ width: VIDEO.width }).webp({ quality: 84 })
      .toBuffer({ resolveWithObject: true });
    videoOutputs.push({
      ...shared, slug: VIDEO.slug + "-poster", file: VIDEO.slug + "-poster.webp", source: "frame-0000.png",
      note: "短片第一格，影片載入前與減少動態時顯示；未後製。", sourceSha256: sha256(first),
      width: poster.info.width, height: poster.info.height, bytes: poster.data.length, data: poster.data,
      output: "/media/video/" + VIDEO.slug + "-poster.webp",
    });
  }

  // Existing screens and guide renders are retained unless a new explicit capture replaces that exact output.
  const townPath = path.join(OUT, "screens/town.webp");
  const town = await readFile(townPath).catch(() => {
    throw new Error("缺少網站既有背景：" + townPath +
      "。此背景原始來源未保存，請先還原網站素材。");
  });
  const townMetadata = await sharp(town).metadata();
  const preserved = [];
  const previous = JSON.parse(await readFile(path.join(OUT, "import-manifest.json"), "utf8"));
  const previousTown = previous.find((entry) => entry.output === "/media/screens/town.webp");
  if (previousTown && previousTown.outputSha256 !== sha256(town)) {
    throw new Error("保留背景與來源清單不符：/media/screens/town.webp");
  }
  for (const entry of previous) {
    if (!/^\/media\/(screens|guide|video)\//.test(entry.output) || entry.output === "/media/screens/town.webp" ||
        [...outputs, ...videoOutputs].some((output) => output.output === entry.output)) continue;
    const retained = await readFile(path.join(SITE, "public", entry.output));
    if (sha256(retained) !== entry.outputSha256) throw new Error("保留截圖與來源清單不符：" + entry.output);
    preserved.push(entry);
  }

  await mkdir(path.join(OUT, "cards"), { recursive: true });
  await mkdir(path.join(OUT, "screens"), { recursive: true });
  await mkdir(path.join(OUT, "guide"), { recursive: true });
  for (const output of outputs) {
    await writeFile(path.join(OUT, output.kind, output.slug + ".webp"), output.data);
    console.log(({ cards: "card", screens: "shot", guide: "guide" })[output.kind] + " -> " +
      output.output + " (" + output.width + "x" + output.height + ")");
  }
  if (videoOutputs.length) await mkdir(path.join(OUT, "video"), { recursive: true });
  for (const output of videoOutputs) {
    await writeFile(path.join(OUT, "video", output.file), output.data);
    console.log("video -> " + output.output + " (" + output.width + "x" + output.height + ", " + output.bytes + " bytes)");
  }
  const manifest = [...outputs, ...videoOutputs].map(({ data, file, ...entry }) => {
    void file;
    return { ...entry, outputSha256: sha256(data) };
  });
  manifest.push(...preserved);
  const retainedTown = !outputs.some((output) => output.output === "/media/screens/town.webp");
  if (retainedTown) manifest.push(previousTown ?? {
    output: "/media/screens/town.webp", outputSha256: sha256(town),
    width: townMetadata.width, height: townMetadata.height,
    retained: true,
    note: "保留網站既有無 UI 主選單背景；原始擷取來源未保存，未宣稱重新匯入。",
  });
  // 已有的項目維持原本順序，新項目排在最後，清單 diff 只顯示真的變了的素材。
  const order = new Map(previous.map((entry, index) => [entry.output, index]));
  manifest.sort((a, b) => (order.get(a.output) ?? previous.length) - (order.get(b.output) ?? previous.length));
  await writeFile(path.join(OUT, "import-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log("完成：" + outputs.length + " 張圖片、" + videoOutputs.length + " 個短片檔匯入，" +
    (preserved.length + Number(retainedTown)) + " 個既有截圖／背景／短片保留；來源與限制見 public/media/import-manifest.json。");
}

main().catch((error) => {
  console.error("素材匯入失敗：" + error.message);
  process.exitCode = 1;
});
