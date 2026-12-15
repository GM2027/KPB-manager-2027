import { writeFileSync } from 'node:fs';
import { createNewCareer } from './src/data/newGameTemplate';
import { simulateNextRegularGame } from './src/engine/simulator';
import { exportCareerJson } from './src/storage/careerStorage';
let c: any = createNewCareer({ teamId: 'LG' as any, gmName: '3D검증', seed: 777 });
c.phase = 'REGULAR_SEASON';
c = simulateNextRegularGame(c).nextCareer;
writeFileSync('tmp_save.json', exportCareerJson(c));
console.log('ok', c.phase, c.gamesPlayed);