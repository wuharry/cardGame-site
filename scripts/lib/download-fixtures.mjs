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
    "manifest": "01882bb9e33a784ae4ca56e0716a6721af6be8614ead1dff50f48ca8683a53f7",
    "platforms": [
      "windows"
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
    "version": "2026.12.29-R45",
    "build": 2026122902,
    "tag": "v2026.12.29-r45",
    "revision": "5e025f0837bed38d159ec0fbbf93e2fe4db3476c",
    "manifest": "d08717be58c4d7f1e573f1d5cd2c7455a9ab00268bb547f91388ebe14b2b9944",
    "platforms": [
      "windows",
      "macos",
      "linux"
    ],
    "artifact": {
      "platform": "macos",
      "filename": "TwilightCodex-macOS-20261229-R45.zip",
      "bytes": 236334303,
      "sha256": "88e661e32171f243700e97962a9f7f2e2cdd06e97cd136540c1a497720a2e6f6",
      "content": {
        "filename": "TwilightCodex-Content-macOS-20261229-R45.pck",
        "bytes": 261542716,
        "sha256": "d0ede58bbf033e44cf9522d5002046abb1148544e38096c7cce49387d4267b80",
        "url": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.29-r45/TwilightCodex-Content-macOS-20261229-R45.pck"
      }
    }
  },
  "linux": {
    "version": "2026.12.29-R45",
    "build": 2026122902,
    "tag": "v2026.12.29-r45",
    "revision": "5e025f0837bed38d159ec0fbbf93e2fe4db3476c",
    "manifest": "d08717be58c4d7f1e573f1d5cd2c7455a9ab00268bb547f91388ebe14b2b9944",
    "platforms": [
      "windows",
      "macos",
      "linux"
    ],
    "artifact": {
      "platform": "linux",
      "filename": "TwilightCodex-Linux-20261229-R45.zip",
      "bytes": 216911505,
      "sha256": "83e79897a3f10410bd437a4a4702a59720c57a4f138e30bd2b04943dbf269c8e",
      "content": {
        "filename": "TwilightCodex-Content-Linux-20261229-R45.pck",
        "bytes": 261542716,
        "sha256": "d0ede58bbf033e44cf9522d5002046abb1148544e38096c7cce49387d4267b80",
        "url": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.29-r45/TwilightCodex-Content-Linux-20261229-R45.pck"
      }
    }
  },
  "android": {
    "version": "2026.12.29-R45",
    "build": 2026122902,
    "tag": "v2026.12.29-r45",
    "revision": "5e025f0837bed38d159ec0fbbf93e2fe4db3476c",
    "manifest": "0b91f9bd4ed1d56cf7e4c6d9114afdc8adba9814270c3ba024143d402fca3566",
    "platforms": [
      "android"
    ],
    "artifact": {
      "platform": "android",
      "filename": "TwilightCodex-Android-20261229-R45.apk",
      "bytes": 195221105,
      "sha256": "cff9fc09b610d8754204d9121236445a139554ac9c19c260e40790201b71c85f",
      "content": {
        "filename": "TwilightCodex-Content-Android-20261229-R45.pck",
        "bytes": 46870408,
        "sha256": "c6614601a5abe045854943f8522d30448e129446e59ed0f61282f3d271491954",
        "url": "https://github.com/wuharry/twilight-codex-downloads/releases/download/v2026.12.29-r45/TwilightCodex-Content-Android-20261229-R45.pck"
      }
    }
  }
};
