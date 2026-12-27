# Fictionwick

**[Open the web studio](https://fictionwick.com/)**　·　[简体中文](examples/README.zh-CN.md)　·　[Read a story](https://fictionwick.com/?view=sample)　·　[Run locally](#run-locally)

Fictionwick is an AI writing studio for **Chinese short fiction**. Bring a first line, work out a scene with your creative director, then read the draft and decide which changes to keep. The interface and the sample story are available in Chinese and English.

[![The Fictionwick home page, with a writing box overlooking a sunlit coast.](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@fd1afebbe2a13bd3d394c1580daf27a6aea3d774/examples/screens/coast-en.png)](https://fictionwick.com/)

## A revision you can read

In [*A Letter Ten Years Late*](https://fictionwick.com/?view=sample), Lin Xia gets a letter she mailed ten years ago. She won't open it until chapter three. An early draft of chapter two gave away what was inside.

> **First draft**　The letter said her father never boarded the ship.
>
> **Reader’s question**　“The envelope is still sealed. How does she know?”
>
> **Final draft**　She turned the envelope over. The blue thread still held the flap snugly shut. Had her father really boarded the ship that day?

Open [Behind the Story](https://fictionwick.com/?view=process) and expand **Compare drafts** in step three. Then [read the revised paragraph in context](https://fictionwick.com/?view=sample&at=edit). The thread gives Lin Xia something she can see, and the reader a reason to turn the page.

## Write your own opening

Try this line on the [coast](https://fictionwick.com/).

> I answered a call for my father. At the other end of the line was my father at twenty.

Choose **Brainstorm** to work through the scene. What could the caller say that would convince you it was him? In the studio, you can keep that conversation beside the manuscript, select a passage for revision, and compare the proposed text before accepting it.

![The studio with a story shelf on the left, a conversation and review notes in the middle, and the candidate manuscript on the right. The screenshot uses a built-in Chinese demo.](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@fd1afebbe2a13bd3d394c1580daf27a6aea3d774/examples/screens/studio.png)

[Sign in to the web studio](https://fictionwick.com/#login) to work on saved stories. You can also [read six earlier stories](examples/README.md) here on GitHub.

## Run locally

| What you want to do | Where to start |
| --- | --- |
| Use the current studio with an account | [fictionwick.com](https://fictionwick.com/) runs in your browser. |
| Explore the redesigned interface | The [web preview](modules/product/fictionwick-web/) runs the home page, story reader and guest editor with local samples. |
| Write with your own model provider | The [classic workspace](README.en.md#quick-start) includes its original UI, local server and review tools. It uses a separate data store. |

For the **web preview**, install Node.js 24 or later with npm, then run the following commands.

```sh
git clone https://github.com/liaowu-alex/Fictionwick.git
cd Fictionwick/modules/product/fictionwick-web
npm ci
npm run dev
```

Open [127.0.0.1:5199](http://127.0.0.1:5199/). The preview uses no API key and makes no model calls. Copy your text before closing the tab. Opening the hosted studio will not transfer a local draft. The hosted backend, account data and deployment configuration are kept outside this repository.

**Desktop download**　An installer hasn't been published yet. Future installers will appear on [GitHub Releases](https://github.com/liaowu-alex/Fictionwick/releases).

## Contributing

[Report an issue](https://github.com/liaowu-alex/Fictionwick/issues) or read the [contribution guide](CONTRIBUTING.en.md). Mention which version you used and remove private writing, account details and API keys from reports.

[AGPL-3.0-only](LICENSE)　·　[Third-party notices](THIRD_PARTY_NOTICES.md)　·　[Reading examples and their terms](examples/README.md)
