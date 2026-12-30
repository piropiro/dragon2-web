// 全27ステージのマップと敵。原作の data/map と data/body をそのまま使う
import D01 from '../../assets/data/stages/D01.txt';
import E01 from '../../assets/data/stages/E01.json';
import D02 from '../../assets/data/stages/D02.txt';
import E02 from '../../assets/data/stages/E02.json';
import D03 from '../../assets/data/stages/D03.txt';
import E03 from '../../assets/data/stages/E03.json';
import D04 from '../../assets/data/stages/D04.txt';
import E04 from '../../assets/data/stages/E04.json';
import D05 from '../../assets/data/stages/D05.txt';
import E05 from '../../assets/data/stages/E05.json';
import D06 from '../../assets/data/stages/D06.txt';
import E06 from '../../assets/data/stages/E06.json';
import D07 from '../../assets/data/stages/D07.txt';
import E07 from '../../assets/data/stages/E07.json';
import D08 from '../../assets/data/stages/D08.txt';
import E08 from '../../assets/data/stages/E08.json';
import D09 from '../../assets/data/stages/D09.txt';
import E09 from '../../assets/data/stages/E09.json';
import D10 from '../../assets/data/stages/D10.txt';
import E10 from '../../assets/data/stages/E10.json';
import D11 from '../../assets/data/stages/D11.txt';
import E11 from '../../assets/data/stages/E11.json';
import D12 from '../../assets/data/stages/D12.txt';
import E12 from '../../assets/data/stages/E12.json';
import D13 from '../../assets/data/stages/D13.txt';
import E13 from '../../assets/data/stages/E13.json';
import D14 from '../../assets/data/stages/D14.txt';
import E14 from '../../assets/data/stages/E14.json';
import D15 from '../../assets/data/stages/D15.txt';
import E15 from '../../assets/data/stages/E15.json';
import D16 from '../../assets/data/stages/D16.txt';
import E16 from '../../assets/data/stages/E16.json';
import D17 from '../../assets/data/stages/D17.txt';
import E17 from '../../assets/data/stages/E17.json';
import D18 from '../../assets/data/stages/D18.txt';
import E18 from '../../assets/data/stages/E18.json';
import D19 from '../../assets/data/stages/D19.txt';
import E19 from '../../assets/data/stages/E19.json';
import D20 from '../../assets/data/stages/D20.txt';
import E20 from '../../assets/data/stages/E20.json';
import D21 from '../../assets/data/stages/D21.txt';
import E21 from '../../assets/data/stages/E21.json';
import D22 from '../../assets/data/stages/D22.txt';
import E22 from '../../assets/data/stages/E22.json';
import D23 from '../../assets/data/stages/D23.txt';
import E23 from '../../assets/data/stages/E23.json';
import D24 from '../../assets/data/stages/D24.txt';
import E24 from '../../assets/data/stages/E24.json';
import D25 from '../../assets/data/stages/D25.txt';
import E25 from '../../assets/data/stages/E25.json';
import D26 from '../../assets/data/stages/D26.txt';
import E26 from '../../assets/data/stages/E26.json';
import D27 from '../../assets/data/stages/D27.txt';
import E27 from '../../assets/data/stages/E27.json';

export interface StageData { map: string; enemies: Record<string, unknown>[] }
const s = (map: string, enemies: unknown): StageData => ({ map, enemies: enemies as Record<string, unknown>[] });
/** STAGES[n - 1] がマップ n */
export const STAGES: StageData[] = [
  s(D01, E01),
  s(D02, E02),
  s(D03, E03),
  s(D04, E04),
  s(D05, E05),
  s(D06, E06),
  s(D07, E07),
  s(D08, E08),
  s(D09, E09),
  s(D10, E10),
  s(D11, E11),
  s(D12, E12),
  s(D13, E13),
  s(D14, E14),
  s(D15, E15),
  s(D16, E16),
  s(D17, E17),
  s(D18, E18),
  s(D19, E19),
  s(D20, E20),
  s(D21, E21),
  s(D22, E22),
  s(D23, E23),
  s(D24, E24),
  s(D25, E25),
  s(D26, E26),
  s(D27, E27),
];
