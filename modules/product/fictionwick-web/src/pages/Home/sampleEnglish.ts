const keySentence = 'She turned the envelope over. The blue thread still held the flap snugly shut. Had her father really boarded the ship that day?'

const chapters = [
  [
    'Return to Sender',
    'The postman handed Lin Xia a registered letter and asked her to sign for it.',
    '“You sent it yourself,” he said.',
    'Her handwriting had been rounder ten years ago. She pressed her thumb to the upper right corner of the envelope. It just covered the character for Xia, blurred by rain. She’d been seventeen that year. After a fight with her father, she’d filled three sheets of thin paper with everything she’d had left to yell at him and mailed them to the ship he was due to sail on.',
    'When the ship failed to come home, her mother banned two words from the house. What if.',
  ],
  [
    'Blue Thread',
    'They were tearing down the post office. Behind the counter, Old Wang was hauling bundles of returned letters out of a metal cabinet.',
    '“Your dad came by,” he said. “I lent him an umbrella that afternoon.”',
    keySentence,
    'She remembered the morning they sailed. At six, the county radio station had started reading out the names of the ships. Her father’s was first. It left port at six forty.',
  ],
  [
    'The Third Sheet',
    'Back home, she ate a bowl of rice down to the last grain before she went to the drawer for the scissors.',
    'It was her letter, all right. She read it line by line. Only when she turned over the third sheet did she find an extra line in pencil.',
    '“Xiaxia, I didn’t get on the ship. I’ll wait for you at the bus station. Bring your acceptance letter. Love, Dad.”',
    'She stacked the sheets again. Her mother had sewn the envelope shut. The end of the thread was tucked away on the left.',
  ],
  [
    'The Last Bus',
    'Her mother was hosing down the courtyard. As Lin Xia read the line aloud, the stream of water stayed on the same paving stone.',
    '“He heard you were going to quit school, so he turned around and came back. A flash flood caught him on the bridge.”',
    'In ten years, this was the first time she’d heard her mother speak of that day’s rain. Water always pooled outside the bus station in a downpour. Her father had taken off his shoes and waited barefoot until the last bus.',
  ],
  [
    'A Reply',
    'On the first day of school, Lin Xia moved the chalk box out of the way and gave each child in her class three sheets of paper.',
    '“Write to yourself ten years from now. You can decide whether to send it.”',
    'She sat down too. Rain blew in through the window and blurred the first line a little.',
    'Dad, I finished school.',
  ],
] as const

const steps = [
  ['Choosing when to open the letter', 'The author decided Lin Xia would open the letter in chapter three. Until then, she could only guess what was inside.'],
  ['Finishing the five chapters', 'The writer built on the first two chapters. We learn who sewed the envelope shut at the end of chapter three. Her mother’s answer comes in chapter four.'],
  ['A reader spots an early reveal', 'Chapter 2 · Paragraph 3'],
  ['Reading the revision', 'Chapter two leaves the question open. Lin Xia first sees her father’s handwriting when she opens the letter in chapter three. On a second read, the sequence made sense. The author chose the third draft as the final version.'],
]

export const englishSample = { keySentence, chapters, steps }
