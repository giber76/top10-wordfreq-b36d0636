# Fastest Top-10 Word Frequency Sprint in Node

`main.ts` (plain JavaScript, Node 22 standard library only) reads the only
`.in` file in `/input` — ASCII lowercase words separated by whitespace — and
writes the ten most frequent words to `/output/<id>.out` as `<word> <count>`,
sorted by count descending with lexicographic ascending tie-breaks (all words
when fewer than ten distinct words exist).

Instead of splitting the file into a string per token and counting in a Map,
it scans the raw bytes once into a custom open-addressing table in a single
`Int32Array`. The first eight letters of each word are packed exactly into
two 32-bit keys, so short words need no allocation or byte comparison; longer
words fold their tail into the probe hash and are always confirmed by a full
byte comparison, so collisions never merge distinct words. The table doubles
at half load, and top-10 selection rejects most distinct words with a single
integer comparison against the current tenth-best count.
