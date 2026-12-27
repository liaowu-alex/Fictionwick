# Fictionwick web preview

[English overview](../../../README.md) · [Chinese guide](../../../examples/README.zh-CN.md) · [Web studio](https://fictionwick.com/)

This directory contains the React and TypeScript interface for a local guest session. Run these commands here with Node.js 24 or newer.

```sh
npm ci
npm run dev
```

1. Open [the home page](http://127.0.0.1:5199/) or try the [moonlit coast](http://127.0.0.1:5199/?scene=night).
2. Open [Behind the Story](http://127.0.0.1:5199/?view=process), expand the comparison and jump to the revised sentence.
3. Return home, tap the landscape, enter a premise and press Enter. Edit the sample opening in the studio.

The guest editor uses a local sample. Keep a copy of your text before you close the tab. Saved ideas and preferences may remain in this browser. Use fictional material on shared devices. Account actions open a link to the hosted studio, with no automatic draft transfer.

The interface, prompts and sample story are in English, including in browsers that previously selected another language. Your own writing stays in its original language. This preview makes no model calls.

## Development

```sh
npm run lint
npm run build
npm run preview
```

The build type-checks the source and writes the preview to the ignored `dist/` directory. Keep the repository layout intact so the build can copy the [lettering license](../../../licenses/ChenYuluoyan-OFL.txt).

- [Home and reader](src/pages/Home/) handle the coast, scene picker, sample chapters and revision walkthrough.
- [Studio](src/router/Studio.tsx) opens the [guest workspace](src/stores/GuestWorkspace.tsx) and the manuscript editor. The [sample opening](src/stores/opening/preview.ts) runs in the browser.
- The [HTTP client](src/services/client.ts) blocks service calls in this build. There is no API proxy. The hosted service and the [classic workspace](../talewick-gui/) use separate interfaces and storage.
- [BoardUI](src/boardui/LICENSE) supplies shared controls. Body text uses locally available fonts. See [third-party notices](../../../THIRD_PARTY_NOTICES.md).
