// The spoken words, each with the second it is said (read from the finished voice). "/" starts the second line.
// [end, "word word / word word", t1 t2 t3 ...]
const RAW: [number, string, string][] = [
  [2.78, 'Il ne te dira pas / que tu lui manques, rhey.', '.35 .5 .62 .74 .92 1.16 1.28 1.4 1.52 2.04'],
  [3.98, 'Il te dira :', '2.88 3.2 3.34'],
  [5.52, '« T’inquiète, / c’est pas grave,', '4.12 4.86 4.94 5.08'],
  [7.3, 't’as du boulot, / et cetera, et cetera. »', '5.64 5.76 5.88 6.26 6.3 6.58 6.62'],
  [9.0, 'Tu vois c’que / j’veux dire ?', '7.72 7.86 7.98 8.14 8.28'],
  [10.98, 'Au début, / un petit canapé,', '9.36 9.5 10.18 10.32 10.5'],
  [12.36, 'ça vous suffisait, rhey.', '11.02 11.08 11.2 11.74'],
  [14.68, 'Vous parliez de rien, / pendant des heures,', '12.5 12.68 13.04 13.12 13.5 13.86 14.14'],
  [17.0, 'vos rêves, vos délires, / et cetera, et cetera.', '14.74 14.84 15.42 15.48 15.92 15.96 16.2 16.24'],
  [19.34, 'Et puis un soir, / t’as dit :', '17.52 17.66 17.78 17.9 18.58 18.8'],
  [20.75, '« Pas ce soir. »', '19.44 19.72 19.86'],
  [22.18, 'Le lendemain :', '21.24 21.44'],
  [23.5, '« Je finis un truc. »', '22.28 22.46 22.64 22.78'],
  [24.72, 'Et après :', '23.92 24.06'],
  [26.3, '« Demain, promis. »', '24.8 25.36'],
  [28.8, 'À chaque fois, / rien de grave, rhey.', '26.72 26.92 27.08 27.62 27.78 27.86 28.2'],
  [30.7, 'Juste quelques / centimètres.', '28.96 29.34 29.62'],
  [31.98, 'Tu vois c’que / j’veux dire ?', '30.84 30.96 31.04 31.2 31.32'],
  [35.0, 'Sauf que son cerveau, lui, / il mesure.', '32.12 32.42 32.58 32.74 33.3 34.14 34.24'],
  [36.88, 'Quand quelqu’un qu’on aime / s’éloigne,', '35.2 35.36 35.74 35.88 36.08'],
  [38.55, 'une petite alarme / s’allume.', '36.94 37.1 37.4 37.78'],
  [40.5, 'Et une question / tourne en boucle :', '38.66 38.82 38.96 39.24 39.56 39.64'],
  [42.1, 'est-ce que je compte encore ?', '40.62 40.82 40.9 40.96 41.14'],
  [43.8, 'Alors il propose moins,', '42.38 42.7 42.86 43.18'],
  [44.88, 'il raconte moins,', '43.88 43.98 44.34'],
  [47.2, 'il dit « ça va », / et cetera, et cetera.', '44.92 45.04 45.62 45.74 46.14 46.18 46.4 46.44'],
  [49.08, 'C’est pas qu’il s’en fout, / rhey.', '47.34 47.6 47.7 47.86 48.06 48.5'],
  [50.94, 'C’est qu’il a peur / de te déranger.', '49.16 49.36 49.52 49.6 49.9 50.04 50.16'],
  [52.16, 'Tu vois c’que / j’veux dire ?', '51.02 51.14 51.24 51.4 51.52'],
  [53.66, 'Et le plus triste ?', '52.48 52.62 52.7 52.8'],
  [56.7, 'Vous êtes toujours / dans la même pièce.', '53.82 54.02 54.18 54.58 54.76 54.86 54.98'],
  [58.94, 'Il te demande pas / de tout lâcher, rhey.', '57.04 57.16 57.3 57.52 57.72 57.84 58.04 58.48'],
  [60.92, 'Il te demande / dix minutes.', '58.98 59.14 59.26 59.62 60.04'],
  [62.6, 'Téléphone retourné.', '61.14 61.48'],
  [64.9, 'Tu te tournes vers lui, / et tu dis :', '62.9 63.14 63.28 63.48 63.62 63.98 64.18 64.3'],
  [66.02, '« Raconte-moi / ta journée,', '64.98 65.38 65.52'],
  [67.72, 'ton boulot, / et cetera, et cetera. »', '66.08 66.2 66.68 66.72 66.94 66.98'],
  [69.7, 'Et là, regarde.', '67.88 68.06 68.6'],
  [72.54, 'Tu vois c’que / j’veux dire ?', '71.28 71.46 71.58 71.72 71.86'],
  [73.68, 'Ce qui lui manque,', '72.76 72.94 73.06 73.18'],
  [75.36, 'c’est pas ton temps, rhey.', '73.74 73.96 74.12 74.3 74.68'],
  [78.0, 'C’est toi.', '75.56 75.8'],
];
export type Caption = { from: number; to: number; lines: { w: string; t: number }[][] };
// « and » stay with their word, and so do the French spaces before : ? ! »
const join = (s: string) => s.replace(/« /g, '«\u00a0').replace(/ (»|\?|!|:)/g, '\u00a0$1');
export const CAPTIONS: Caption[] = RAW.map(([to, text, times], n) => {
  const t = times.split(' ').map(Number);
  let i = 0;
  const lines = join(text).split(' / ').map((l) => l.split(' ').map((w) => ({ w, t: t[i++] })));
  if (i !== t.length) throw new Error(`caption ${n} "${text}": ${i} words, ${t.length} times`);
  return { from: t[0], to, lines };
});
