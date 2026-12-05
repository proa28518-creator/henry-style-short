// Henry Molaison: the man who could not make a new memory. An original film in the measured Ricks Clips grammar
// (see the project's teardown): a shot per phrase, macros on the numbers, hard cuts, a held callback at the end.
// The narration is the user's own recording (public/henry/voice.wav); words.json is its word timings, converted
// from the supplied timestamps.txt. No music: the reference for this channel is narrator voice only.
import { FilmDef, Word } from '../../types';
import { DURATION, Film } from './film';
import words from './words.json';

export const henry: FilmDef = {
  id: 'Henry',
  duration: DURATION,
  words: words as Word[],
  voice: 'henry/voice.wav',
  // the captions, from the employer's style guide: Arabic in Cairo Black, white with a thin black outline and no
  // box, centred at 70% of the height, one to two words at a time changing on the spoken word (the kit's grouping
  // takes a second word only to hold a caption a beat longer; groups break at the script's punctuation)
  captions: {
    words: 2,
    minHold: 0.65,
    y: 0.7,
    lead: 0.1,
    font: 'Cairo',
    weight: 900,
    size: 76,
    color: '#FCFCFA',
    stroke: 5,
    strokeColor: '#080606',
    shadow: '0px 4px 8px rgba(0,0,0,0.55)',
  },
  create: (canvas, o) => Film.create(canvas, o),
};
