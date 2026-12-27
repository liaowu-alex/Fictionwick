# Third-party notices / 第三方声明

Fictionwick's original software is licensed under AGPL-3.0-only. Third-party components retain their original terms.

## Web preview / 新版前端

- The shared controls in [fictionwick-web/src/boardui](modules/product/fictionwick-web/src/boardui/) adapt [BoardUI](https://github.com/BoardUI/boardui/tree/8190cb4318307e7c3ed193e2a6bc6c18fcc73517). Copyright (c) 2026 Mertcan Dundar Esmergul (BoardUI). [MIT license](modules/product/fictionwick-web/src/boardui/LICENSE).
- The two lettering subsets, Valley Note and Wing Note, use [Chenyuluoyan](https://github.com/Chenyu-otf/chenyuluoyan_thin/releases/tag/v2.0). Copyright (c) 2022, Wang, Li-Yu and Liu, Wei-Chen. [SIL Open Font License 1.1](licenses/ChenYuluoyan-OFL.txt).
- The preview installs `@remixicon/react` 4.9.0 from npm under the [Remix Icon License 1.0](https://github.com/Remix-Design/RemixIcon/blob/master/License). It uses the system font stack for body text. The classic workspace below pins a different icon version.

## Classic workspace / 经典版

- **BoardUI**: source-owned components under `modules/product/talewick-gui/src/components/` and associated theme/styles/utilities are based on the public free BoardUI source. Copyright (c) 2026 Mertcan Dundar Esmergul (BoardUI). [MIT text](licenses/BoardUI-MIT.txt). [Upstream](https://github.com/BoardUI/boardui). Local component paths were checked against the public source tree; product adaptations remain in place. No Pro components are intentionally included.
- **Inter** and **Ma Shan Zheng**: installed through Fontsource, licensed under SIL OFL 1.1. See [Inter](licenses/fontsource-inter-LICENSE) and [Ma Shan Zheng](licenses/fontsource-ma-shan-zheng-LICENSE). Fonts are bundled during the local build.
- **Remix Icon**: pinned to `@remixicon/react@4.6.0` (Apache-2.0), rather than later versions with different terms. [License text](licenses/RemixIcon-Apache-2.0.txt). [Upstream](https://github.com/Remix-Design/RemixIcon).
- Other npm dependencies, including React, React Aria, AI SDK, Tailwind CSS, and Motion, are installed from the pinned lockfile. Their license files and notices remain with their packages. The repository does not include `node_modules` or built bundles.

Reading examples in `examples/` are excluded from the software AGPL grant; see their README. No private source corpus, private analysis library, or historical runtime data is distributed.
