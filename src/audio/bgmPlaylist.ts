import { resolvePublicAssetUrl } from '../utils/assetUrl';

export interface BgmTrack {
  id: string;
  title: string;
  file: string;
  mood: '메인 테마' | '서머 · 경쾌' | '열정 · 스피드' | '감성 · 엔딩';
}

export const BGM_PLAYLIST: readonly BgmTrack[] = [
  { id: 'diamond-season', title: '다이아몬드의 계절 (Diamond Season)', file: '01_diamond_season.mp3', mood: '메인 테마' },
  { id: 'our-season', title: '우리의 시즌 (Our Season)', file: '02_our_season.mp3', mood: '메인 테마' },
  { id: 'next-inning', title: '次のイニングへ (Next Inning)', file: '03_next_inning.mp3', mood: '메인 테마' },
  { id: 'diamond-season-2', title: '다이아몬드의 계절', file: '04_diamond_season_2.mp3', mood: '메인 테마' },
  { id: 'our-season-kor', title: '우리의 계절', file: '05_our_season_2.mp3', mood: '메인 테마' },
  { id: 'our-season-kor-2', title: '우리의 계절 2', file: '06_our_season_3.mp3', mood: '메인 테마' },
  { id: 'diamond-summer-dash', title: 'Diamond Summer Dash!', file: '07_diamond_summer_dash.mp3', mood: '서머 · 경쾌' },
  { id: 'beyond-the-summer', title: 'Beyond the Summer', file: '08_beyond_the_summer.mp3', mood: '서머 · 경쾌' },
  { id: 'summer-motion', title: 'Summer Motion', file: '09_summer_motion.mp3', mood: '서머 · 경쾌' },
  { id: 'velocity', title: 'Velocity', file: '10_velocity.mp3', mood: '열정 · 스피드' },
  { id: 'apex-pace', title: 'Apex Pace', file: '11_apex_pace.mp3', mood: '열정 · 스피드' },
  { id: 'apex-pace-2', title: 'Apex Pace 2', file: '12_apex_pace_2.mp3', mood: '열정 · 스피드' },
  { id: 'full-sprint', title: 'Full Sprint', file: '13_full_sprint.mp3', mood: '열정 · 스피드' },
  { id: 'full-sprint-2', title: 'Full Sprint 2', file: '14_full_sprint_2.mp3', mood: '열정 · 스피드' },
  { id: 'full-swing', title: 'Full Swing', file: '15_full_swing.mp3', mood: '열정 · 스피드' },
  { id: 'full-swing-2', title: 'Full Swing 2', file: '16_full_swing_2.mp3', mood: '열정 · 스피드' },
  { id: 'see-you-next-season', title: 'See You Next Season', file: '17_see_you_next_season.mp3', mood: '감성 · 엔딩' },
  { id: 'clean-pass', title: 'Clean Pass', file: '18_clean_pass.mp3', mood: '열정 · 스피드' },
  { id: 'level-up-the-field', title: 'Level Up The Field', file: '19_level_up_the_field.mp3', mood: '열정 · 스피드' },
  { id: 'full-count-bounce', title: 'Full Count Bounce', file: '20_full_count_bounce.mp3', mood: '서머 · 경쾌' },
  { id: 'full-count', title: '풀카운트 (Full Count)', file: '21_full_count.mp3', mood: '서머 · 경쾌' },
  { id: 'running-our-season', title: '우리의 계절을 달려서', file: '22_running_our_season.mp3', mood: '감성 · 엔딩' },
  { id: 'afternoon-on-the-pitch', title: '오후의 그라운드 (Afternoon on the Pitch)', file: '23_afternoon_on_the_pitch.mp3', mood: '서머 · 경쾌' },
  { id: 'grand-slam', title: 'Grand Slam', file: '24_grand_slam.mp3', mood: '열정 · 스피드' },
  { id: 'game-on-gear-change', title: 'GAME ON / ギアチェンジ', file: '25_game_on_gear_change.mp3', mood: '열정 · 스피드' },
  { id: 'overdrive', title: 'OVERDRIVE', file: '26_overdrive.mp3', mood: '열정 · 스피드' },
  { id: 'home-run-drive', title: 'Home Run Drive', file: '27_home_run_drive.mp3', mood: '열정 · 스피드' },
  { id: 'aero', title: 'Aero', file: '28_aero.mp3', mood: '서머 · 경쾌' },
  { id: 'apex-runner', title: 'APEX RUNNER', file: '29_apex_runner.mp3', mood: '열정 · 스피드' },
  { id: 'apex-velocity', title: 'APEX VELOCITY (頂点の向こうへ)', file: '30_apex_velocity.mp3', mood: '열정 · 스피드' },
  { id: 'brand-new-sky', title: 'Brand New Sky', file: '31_brand_new_sky.mp3', mood: '서머 · 경쾌' },
  { id: 'diamond-sky', title: 'Diamond Sky', file: '32_diamond_sky.mp3', mood: '메인 테마' },
  { id: 'grand-slam-2', title: 'Grand Slam 2', file: '33_grand_slam_2.mp3', mood: '열정 · 스피드' },
  { id: 'ground-of-youth', title: 'Ground of Youth', file: '34_ground_of_youth.mp3', mood: '메인 테마' },
  { id: 'kick-and-glide', title: 'Kick & Glide', file: '35_kick_and_glide.mp3', mood: '서머 · 경쾌' },
  { id: 'light-work', title: 'LIGHT WORK', file: '36_light_work.mp3', mood: '열정 · 스피드' },
  { id: 'limitless-ground', title: 'Limitless Ground', file: '37_limitless_ground.mp3', mood: '메인 테마' },
  { id: 'shift-and-snap', title: 'SHIFT & SNAP', file: '38_shift_and_snap.mp3', mood: '열정 · 스피드' },
  { id: 'strike-for-glory', title: 'Strike for Glory', file: '39_strike_for_glory.mp3', mood: '열정 · 스피드' },
  { id: 'two-step-pace', title: 'Two-Step Pace', file: '40_two_step_pace.mp3', mood: '서머 · 경쾌' },
] as const;

export function resolveBgmTrackUrl(track: BgmTrack): string {
  return resolvePublicAssetUrl(`/audio/bgm/${track.file}`);
}
