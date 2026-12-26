// 把系统里的 Noto CJK 字体裁成站点用得到的子集 → public/fonts/*.woff2
//
// 用法：npm run fonts
// 需要：python3 + fonttools（提供 pyftsubset）、本机的 Noto CJK 字体文件
// 字体源路径可以用环境变量覆盖：
//   FONT_SERIF_SRC=/path/NotoSerifCJK-Regular.ttc FONT_SANS_SRC=/path/NotoSansCJK-Regular.ttc
//
// 字符集 = GB2312 一级常用字（3755 字）∪ 站内实际出现的字 ∪ ASCII ∪ 常用标点
// 这样新文章里只要不是特别生僻的字都有，没覆盖到的会自然回退到系统字体。

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "public", "fonts");

const TARGETS = [
  {
    key: "serif",
    out: "noto-serif-sc-subset.woff2",
    label: "标题（衬线）",
    env: "FONT_SERIF_SRC",
    candidates: [
      "/system/fonts/NotoSerifCJK-Regular.ttc",
      "/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc",
      "/usr/share/fonts/noto-cjk/NotoSerifCJK-Regular.ttc",
    ],
  },
  {
    key: "sans",
    out: "noto-sans-sc-subset.woff2",
    label: "正文（无衬线）",
    env: "FONT_SANS_SRC",
    candidates: [
      "/system/fonts/NotoSansCJK-Regular.ttc",
      "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
      "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc",
    ],
  },
];

const SIZE_BUDGET = 1.2 * 1024 * 1024;

/** GB2312 一级字（3755 个常用字）+ 标点 + ASCII */
function commonCharset() {
  const decoder = new TextDecoder("gb2312");
  const set = new Set();

  for (let hi = 0xb0; hi <= 0xd7; hi++) {
    for (let lo = 0xa1; lo <= 0xfe; lo++) {
      const ch = decoder.decode(new Uint8Array([hi, lo]));
      if (ch && ch !== "\uFFFD") set.add(ch);
    }
  }
  for (let c = 0x20; c < 0x7f; c++) set.add(String.fromCharCode(c));
  for (const ch of "“”‘’—…·、。，；：？！（）《》〈〉【】「」『』～／×→↑←↓") set.add(ch);

  return set;
}

async function collectSourceText() {
  const texts = [];
  const targets = [];

  const postsDir = path.join(root, "content", "posts");
  try {
    for (const f of await readdir(postsDir)) {
      if (f.endsWith(".md")) targets.push(path.join(postsDir, f));
    }
  } catch {
    /* 没文章就跳过 */
  }

  for (const f of await readdir(root)) {
    if (f.endsWith(".html")) targets.push(path.join(root, f));
  }

  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (/\.(ts|css|html)$/.test(entry.name)) targets.push(full);
    }
  }
  await walk(path.join(root, "src"));

  for (const file of targets) texts.push(await readFile(file, "utf8"));
  return texts.join("\n");
}

/** 问一下 fontTools，TTC 里简体中文那一面的序号是多少（Noto CJK 一般在 2） */
function findScFaceIndex(fontPath) {
  const script = `
from fontTools.ttLib import TTCollection
c = TTCollection(${JSON.stringify(fontPath)}, lazy=True)
names = [f['name'].getDebugName(4) or '' for f in c.fonts]
hit = next((i for i, n in enumerate(names) if 'SC' in n), 0)
print(hit)
`;
  try {
    const out = execFileSync("python3", ["-c", script], { encoding: "utf8" }).trim();
    return Number(out) || 0;
  } catch {
    return 0;
  }
}

function pickFont(target) {
  const configured = process.env[target.env];
  if (configured && existsSync(configured)) return configured;
  return target.candidates.find((p) => existsSync(p)) ?? null;
}

async function main() {
  const set = commonCharset();
  for (const ch of await collectSourceText()) {
    if (ch.trim() && ch !== "\n" && ch !== "\r") set.add(ch);
  }
  const charset = [...set].join("");
  const charsetFile = path.join(os.tmpdir(), "liquid-glass-blog-charset.txt");
  await writeFile(charsetFile, charset, "utf8");
  console.log(`[fonts] 字符集 ${set.size} 个字符（GB2312 一级 + 站内用字）`);

  await mkdir(outDir, { recursive: true });

  for (const target of TARGETS) {
    const fontPath = pickFont(target);
    if (!fontPath) {
      console.error(`[fonts] ${target.label}：找不到字体文件，用 ${target.env} 指定路径`);
      process.exitCode = 1;
      continue;
    }

    const face = findScFaceIndex(fontPath);
    const outFile = path.join(outDir, target.out);
    execFileSync(
      "pyftsubset",
      [
        fontPath,
        `--font-number=${face}`,
        `--text-file=${charsetFile}`,
        "--flavor=woff2",
        // 不带任何 OpenType layout 特征（GSUB/GPOS）：中文横排用不上，
        // 带上 ccmp/locl 就会从 0.96MB 涨到 1.32MB，超 1.2MB 预算
        "--layout-features=",
        "--no-hinting",
        `--output-file=${outFile}`,
      ],
      { stdio: "inherit" },
    );

    const size = (await readFile(outFile)).byteLength;
    const mb = (size / 1024 / 1024).toFixed(2);
    const ok = size <= SIZE_BUDGET ? "✅" : "⚠️ 超了 1.2MB 预算";
    console.log(`[fonts] ${target.label} → public/fonts/${target.out} ${mb}MB (face #${face}) ${ok}`);
  }
  console.log("[fonts] 完事。CSS 在 src/styles/fonts.css 里按这两个文件名引用。");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
