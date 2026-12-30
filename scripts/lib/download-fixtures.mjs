/** Synthetic packages for download-flow tests; these never modify published metadata. */
export function availableFixture(build) {
  const platform = { windows: "Windows", macos: "macOS", linux: "Linux", android: "Android" }[build.id];
  const releaseBase = "https://github.com/wuharry/twilight-codex-downloads/releases/download/fixture";
  const filename = `PaperRaven-${platform}-fixture-Content.pck`;
  return {
    ...build,
    status: "available", hotfix: undefined, onlineUpdate: undefined,
    file: `TwilightCodex-${platform}-fixture.${build.id === "android" ? "apk" : "zip"}`,
    version: "fixture", build: 1, minimumBuild: 1, protocol: 1,
    bytes: 1048576, size: "1.0 MiB", sha256: "a".repeat(64), releaseBase,
    note: "測試用版本說明。", noteEn: "Synthetic release notes for tests.",
    mirrorProvider: undefined, mirrorPageUrl: undefined,
    content: build.delivery === "streamed" ? {
      filename, bytes: 422201600, sha256: "b".repeat(64), url: `${releaseBase}/${filename}`,
    } : undefined,
  };
}

// R46 release manifests, independent of the website data.
export const releasePins = {
  "windows": {
    "version": "2026.12.30-R46",
    "build": 2026123001,
    "tag": "v2026.12.30-r46",
    "revision": "62450f18771a31bf1f2a56e7a47bbcbb06c3fb6b",
    "manifest": "1cb83d58507110773690549c004235a416968d1a4d925d4a2ebb091f38bed944",
    "platforms": [
      "windows",
      "macos",
      "linux"
    ],
    "artifact": {
      "platform": "windows",
      "filename": "TwilightCodex-Windows-20261230-R46.zip",
      "bytes": 214457241,
      "sha256": "842edf3788b557906ba6b4f3554fe97ee4c312a0e3eec203e1e4a92f5ba6fda9",
      "content": {
        "filename": "TwilightCodex-Content-Windows-20261230-R46.pck",
        "bytes": 261542716,
        "sha256": "d0ede58bbf033e44cf9522d5002046abb1148544e38096c7cce49387d4267b80",
        "url": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.30-r46/TwilightCodex-Content-Windows-20261230-R46.pck"
      }
    }
  },
  "macos": {
    "version": "2026.12.30-R46",
    "build": 2026123001,
    "tag": "v2026.12.30-r46",
    "revision": "62450f18771a31bf1f2a56e7a47bbcbb06c3fb6b",
    "manifest": "1cb83d58507110773690549c004235a416968d1a4d925d4a2ebb091f38bed944",
    "platforms": [
      "windows",
      "macos",
      "linux"
    ],
    "artifact": {
      "platform": "macos",
      "filename": "TwilightCodex-macOS-20261230-R46.zip",
      "bytes": 236362032,
      "sha256": "7dfb5643899164e91317ccb8d23f986c5cdc7d9dd7bf7c708a6d006b82342112",
      "content": {
        "filename": "TwilightCodex-Content-macOS-20261230-R46.pck",
        "bytes": 261542716,
        "sha256": "d0ede58bbf033e44cf9522d5002046abb1148544e38096c7cce49387d4267b80",
        "url": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.30-r46/TwilightCodex-Content-macOS-20261230-R46.pck"
      }
    }
  },
  "linux": {
    "version": "2026.12.30-R46",
    "build": 2026123001,
    "tag": "v2026.12.30-r46",
    "revision": "62450f18771a31bf1f2a56e7a47bbcbb06c3fb6b",
    "manifest": "1cb83d58507110773690549c004235a416968d1a4d925d4a2ebb091f38bed944",
    "platforms": [
      "windows",
      "macos",
      "linux"
    ],
    "artifact": {
      "platform": "linux",
      "filename": "TwilightCodex-Linux-20261230-R46.zip",
      "bytes": 216933552,
      "sha256": "2859dc83944ee138ea34dd71784601c542176d7b7ce0b281cf6f8e15652ae350",
      "content": {
        "filename": "TwilightCodex-Content-Linux-20261230-R46.pck",
        "bytes": 261542716,
        "sha256": "d0ede58bbf033e44cf9522d5002046abb1148544e38096c7cce49387d4267b80",
        "url": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.30-r46/TwilightCodex-Content-Linux-20261230-R46.pck"
      }
    }
  },
  "android": {
    "version": "2026.12.30-R46",
    "build": 2026123001,
    "tag": "v2026.12.30-r46",
    "revision": "62450f18771a31bf1f2a56e7a47bbcbb06c3fb6b",
    "manifest": "0b56e69ff3d0e01690567497c630bf92615b1f63cda246793c11d3b25513af2f",
    "platforms": [
      "android"
    ],
    "artifact": {
      "platform": "android",
      "filename": "TwilightCodex-Android-20261230-R46.apk",
      "bytes": 195250125,
      "sha256": "a5f913963e4d210e7991714bda4b8afee513f3c2cabb099371d3db8c1827f08f",
      "content": {
        "filename": "TwilightCodex-Content-Android-20261230-R46.pck",
        "bytes": 46870392,
        "sha256": "c8c6eb1ee9c20cd28cd84f7e1bbcabaf13ae86e4976a2f618474163e2ed3b96b",
        "url": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.30-r46/TwilightCodex-Content-Android-20261230-R46.pck"
      }
    }
  }
};
