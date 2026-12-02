// Pure helpers shared with the browser (lib/consumption.ts reads files, so it stays on the server).
interface Point { solar?: number; current?: number; dcdcW?: number }

/** Watts from something other than the sun (shore charger, DC-DC while driving): the DC-DC's own reading, or what
 *  the battery takes beyond the sun once the usual draw for that hour is added back. */
export function externalInput(p: Point, volts: number, usual: number) {
  const dcdc = p.dcdcW ?? 0;
  // only when the battery really takes more than sun + DC-DC; the usual draw just sizes it (a quiet evening with
  // the MultiPlus off read as « shore 67 W » when it was added before the test)
  const net = volts * (p.current ?? 0) - (p.solar ?? 0) - dcdc;
  return dcdc + (net > 40 ? net + usual : 0);
}
