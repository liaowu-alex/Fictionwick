# Fictionwick

[![English](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@aaaffae553370d6f031e9f66e384a90165c0519d/lang-en-active.svg)](#fictionwick "English") [![简体中文](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@aaaffae553370d6f031e9f66e384a90165c0519d/lang-zh.svg)](examples/README.zh-CN.md "切换到简体中文") &nbsp; ![Classic workspace · Node.js 22.13+ · Python 3.10+ · License AGPL-3.0-only](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@aaaffae553370d6f031e9f66e384a90165c0519d/badges.svg "Classic workspace requirements. The web preview uses Node.js 24 or later.")

**[Open the web studio](https://fictionwick.com/)** · [Read a sample](https://fictionwick.com/?view=sample) · [Run the English preview](#run-locally)

https://github.com/user-attachments/assets/0e8b63b5-4074-46d5-98a9-00fa0629927a

Fictionwick is an AI writing studio for short fiction. Work out a scene with your story director while the manuscript stays open beside the conversation. Compare revisions line by line and decide what to keep.

[![The Fictionwick home page with a space to write a first line overlooking a sunlit coast.](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@9aef837973f597c42d8b3c04e3e4c39566b0b342/examples/screens/coast-en.jpg)](https://fictionwick.com/)

## Start with one line

In the [local preview](#run-locally), click the coast, leave **Brainstorm** selected and enter this line.

> The tape recorder in the shop window was playing my voice.

Press Enter to open *Eleven Seconds*. A repairman plays the last few seconds of the tape. Under the hiss, a child whispers, “Did I sound like her that time?”

![The story shelf, the director’s question about the child on the tape and the editable first chapter of Eleven Seconds.](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@9aef837973f597c42d8b3c04e3e4c39566b0b342/examples/screens/studio.png)

Who walks into the repair shop next? Try writing their entrance in **Draft**. The preview pairs your opening with a built-in scene and a suggestion so you can try the editor without a model or an API key.

## See what changed between drafts

In [*A Letter Ten Years Late*](https://fictionwick.com/?view=sample), Lin Xia receives a letter she mailed ten years ago. She opens it in chapter three. An early draft of chapter two had already given away what was inside.

> **First draft**<br>
> The letter said her father never boarded the ship.
>
> **Reader’s question**<br>
> “The envelope is still sealed. How does she know?”
>
> **Final draft**<br>
> She turned the envelope over. The blue thread still held the flap snugly shut. Had her father really boarded the ship that day?

The blue thread gives Lin Xia something she can see and leaves the reader with a question. Open [Behind the Story](https://fictionwick.com/?view=process), expand **Compare drafts** in step three, then [read the revised paragraph in context](https://fictionwick.com/?view=sample&at=edit).

<details>
<summary>View the draft comparison</summary>

![Behind the Story shows the original line, a reader’s question and the revision in chapter two.](https://cdn.jsdelivr.net/gh/liaowu-alex/Fictionwick@9aef837973f597c42d8b3c04e3e4c39566b0b342/examples/screens/revision.png)

</details>

## Run locally

The [web preview](modules/product/fictionwick-web/) includes the English home page, five sample chapters, the revision walkthrough and the guest editor. Install Node.js 24 or later with npm, then run these commands.

```sh
git clone https://github.com/liaowu-alex/Fictionwick.git
cd Fictionwick/modules/product/fictionwick-web
npm ci
npm run dev
```

Open [127.0.0.1:5199](http://127.0.0.1:5199/). The controls stay in English, and your manuscript keeps the language you write in. **Copy your draft before closing the tab.** The preview makes no model calls and does not transfer drafts to the hosted studio.

| Version | Where to start |
| --- | --- |
| Web studio | [Sign in](https://fictionwick.com/#login) to continue a saved story. The live site may differ from the preview shown above. |
| Classic workspace | [Set up a local server and your own model provider](README.en.md#quick-start). The classic version keeps its original interface and separate library. |
| Desktop app | The installer is still pending. Downloads will appear on [GitHub Releases](https://github.com/liaowu-alex/Fictionwick/releases). |

The hosted backend, account data and deployment configuration are kept outside this repository.

## Contributing

[Report an issue](https://github.com/liaowu-alex/Fictionwick/issues) or read the [contribution guide](CONTRIBUTING.en.md). Mention which version you used and remove private writing, account details and API keys from reports.

[Reading examples and terms](examples/README.md) · [Chinese guide](examples/README.zh-CN.md) · [AGPL-3.0-only](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
