/**
 * 3D 중계 — 사용자 제공 구장 3D 모델(관중석·외관) 배치
 *
 * 제공 모델은 축소 모형 비율이라 그라운드 크기가 실제와 다르다. 경기 표시 기준(베이스 27.43m·담장 거리)은
 * 절차 그라운드(Stadium.tsx)가 그대로 맡고, 모델은 '담장 바깥'만 쓴다:
 *  1) 모델의 홈플레이트를 원점·중견수 방향을 -Z 로 맞추고
 *  2) 방위각마다 모델 담장 반경(Bm)을 정점에서 자동 측정해, 우리 담장 반경(Bt)에서 관중석이 시작하도록 방사형으로 늘린다.
 *  3) 모델 그라운드(담장 안)는 절차 그라운드 아래로 내려 숨긴다.
 * 관중 배치용 좌석 위치(윗면 삼각형)도 함께 계산한다.
 */
import { KBO_TEAMS } from '../../data/kboTeams';
import type { TeamId } from '../../types/kbo';
import { getCustomTeamLogo } from '../../utils/customTeamLogoRegistry';
import { isTeamNameCustomized } from '../../utils/customTeamNameRegistry';
import { stadiumNameForShellMatch } from '../stadiumAlias';
import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { resolvePublicAssetUrl } from '../../utils/assetUrl';
import { fieldMaterial } from './fieldMaterial';
import { buildDaejeonPark } from './daejeonPark';
import { buildFenceLetters, buildFenceSkin, buildStandBoards, type FenceLetters, type StandBoard } from './fenceLettering';
import { buildShellBackstop, type BackstopSpec } from './backstopBoards';
import { dressExterior, markProps } from './shellFacade';
import { buildGocheokDome } from './gocheokDome';
import { buildDeckRibbon, buildLightTowers, trimRoof, type LightTower } from './standExtras';
import { applySurface, convertShellMaterials } from './shellPbr';
import { GRASS_TEXTURE_URLS, LIVE3D_ASSET_BASE } from '../assetRegistry';
import { boundaryRadius, FIRST_BASE, HANWHA_BALLPARK_DIMENSIONS, isJamsilAltParkSeason, MOUND_DISTANCE_M, SECOND_BASE, THIRD_BASE, type FieldDimensions } from '../fieldGeometry';

interface ShellConfig {
  file: string;
  /** 모델 좌표의 홈플레이트 (x, z) */
  plate: [number, number];
  /** 중견수 방향이 -Z 에서 +X 쪽으로 돌아간 각도(도) */
  rotDeg: number;
  /** 그라운드 높이 측정 광선 시작 높이 (돔 지붕 아래에서 쏘기 · 기본 5) */
  rayY?: number;
  /** 그라운드 면이 기울어진 모델: 내야~외야 여러 점으로 평면을 맞춰 높이 기준으로 사용 */
  groundFit?: boolean;
  /**
   * 실제 크기 모델 (1 단위 = 1m, 홈 = 원점, 중견수 = -Z): 늘이지 않고 그대로 배치.
   * lodFiles = [높음·최상, 보통, 낮음] 화질별 파일
   */
  native?: { lodFiles: [string, string, string] };
  /** 파일 대신 코드로 짓는 구장 */
  builder?: 'daejeon';
  /** 홈팀 테마 (잠실 LG·두산 공용 모델: Theme_* 재질의 광고·로고·색을 홈팀 것으로 교체) */
  theme?: 'lg' | 'doosan';
  /**
   * 사용자 제공 원본 OBJ 모델을 변환 없이 직접 로드 (OBJLoader + MTLLoader). 메시·재질·텍스처는 원본 그대로,
   * 방향은 객체 Transform(rotYDeg)만 조정. hideMaterials = 게임 그라운드와 겹치는 원본 그라운드 재질(표시만 끔)
   */
  originalObj?: {
    dir: string;
    obj: string;
    mtl: string;
    rotYDeg: number;
    hideMaterials: string[];
    /** 전광판 화면 재질 이름 → 경기 전광판 화면을 입힐 메시 (LED_Main 으로 표시) */
    ledMaterial?: string;
    /**
     * 관중석 면 재질 (원본은 관중 그림을 입힌 경사면) → 그 위에 3D 좌석을 줄지어 배치 (스타디움 형상은 그대로)
     * slope = 경사 관중석 · flat = 평평한 관중석 (홈 방향으로 좌석 배치)
     */
    seatSurfaces?: {
      slope: string[];
      flat: string[];
      palette?: SeatPalette;
    };
    /** 더그아웃 지붕 띠 (재질 이름) → 검정 바탕 · 흰 글씨 · 최신 구단 로고로 다시 그림 (원본 파일은 그대로) */
    dugoutBanner?: { material: string; text: string };
    /** 뚫린 돔 지붕을 채움: 지붕 띠 재질 이름 (안쪽 테두리를 읽어 막 지붕·천장 철골·조명·좌우 화면을 지음) */
    domeRoof?: { cladding: string; hide: string[] };
    /** 원본에 빠진 조명탑 · 2층 앞 띠 전광판 · 실제보다 길게 덮인 지붕 걷어내기 */
    lightTowers?: LightTower[];
    deckRibbon?: { material: string; y: number; h: number; from: number; to: number; text: string; color: string };
    trimRoof?: { materials: string[]; deg: number; y: number };
    /** 전광판 위 빨간 조명 간판(구단명·로고·시계) + 철탑 꼭대기 빨간 항공등 */
    scoreboardCrown?: { text: string };
    /** 표시하지 않을 재질 (메시 형상은 그대로, 보이기만 끔) */
    invisibleMaterials?: string[];
    /** 사진 투명 부분을 잘라내 그릴 재질 (배경 사진 등) */
    cutoutMaterials?: string[];
    /** 재질 사진 교체 (형상·UV 그대로, 사진 반복 배율·위치만 지정) */
    retexture?: { material: string; file: string; repeat: [number, number]; offset?: [number, number] }[];
    /** 외야 담장 광고: 담장 안쪽 면을 따라 광고 이미지를 이어 붙임 (모델 형상은 그대로, 앞에 얇게 덧댐) */
    fenceAds?: { wallMaterial: string; backstopMaterial?: string; hideMaterials: string[]; dir: string; ads: string[]; logoSheet?: string; logoGrid?: [number, number]; panelY0?: number; panelH?: number; letters?: FenceLetters; boards?: StandBoard[]; backstop?: Partial<BackstopSpec> };
    /** 재질 이름 → 교체 텍스처 경로 (원본 파일은 그대로 두고 불러온 뒤 재질의 텍스처만 교체) */
    textureOverrides?: Record<string, string>;
  };
  /** 초대형 가로형 전광판(빅보드) — 넓은 비율 전광판 화면(선수 정보·투구 정보·연출 포함)을 그림 */
  bigboard?: boolean;
  /** 사직야구장 전광판 화면 (좌우 광고판·라인업·타자 정보·이닝별 점수) */
  sajikBoard?: boolean;
}

/** 좌석 구역 색 */
interface SeatPalette {
  upper: string;
  behindHome: string;
  infieldSide: string;
  main: string;
  /** 외야석 (중견수에서 46도 안쪽) */
  outfield?: string;
  /** 위층으로 보는 높이 · 각도 */
  upperY?: number;
  upperDeg?: number;
  /** 내야 아래층을 각도로 나눔: [이 각도보다 홈 쪽이면, 색] 큰 각도부터 */
  bands?: [number, string][];
}

/** 구장 모델 (홈플레이트 위치·방향은 위에서 내려다본 렌더로 측정) */
// 서울 듀오스 스타디움(잠실 · 듀오스 홈): 사용자 제공 원본 모델 'Jamsil_baseball_stadium.obj' 를 그대로 직접 로드 (변환·재제작 없음)
//  원본 좌표 = 홈플레이트 원점 · 1루선 +X · 3루선 -Z → Y 축 +45도 회전(Transform)만으로 중견수 = -Z
const JAMSIL_LG_ORIGINAL: ShellConfig = {
  file: 'jamsil_lg_original',
  plate: [0, 0],
  rotDeg: 0,
  native: { lodFiles: ['jamsil_lg_original', 'jamsil_lg_original', 'jamsil_lg_original'] },
  originalObj: {
    dir: 'jamsil_lg_original',
    obj: 'Jamsil_baseball_stadium.obj',
    mtl: 'Jamsil_baseball_stadium.mtl',
    rotYDeg: 45,
    hideMaterials: [
      'Baseball_grass', 'Groundcover_Sand_Smooth1', 'home_plate1', 'home_plate2', 'pitchingrubber', 'pitchingrubber1',
      'image_qv', 'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_46810295',
      'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_1',
    ],
    ledMaterial: 'videoboard',
    textureOverrides: {
      lg_twins: '/logos/hd/LG.png',
      Home_Dugout: 'Jamsil_baseball_stadium_Textures/Home_Dugout.png',
      Away_Dugout: 'Jamsil_baseball_stadium_Textures/Away_Dugout.png',
      OutfieldAd1: 'Jamsil_baseball_stadium_Textures/OutfieldAd1.png',
      LG: 'Jamsil_baseball_stadium_Textures/LG.png',
    },
    invisibleMaterials: ['skyline_day'],
    seatSurfaces: {
      slope: ['crowd_new_1', 'crowd_new_2', 'Crowd_new_3'],
      flat: [],
      palette: { upper: '#24407c', behindHome: '#1b2f63', infieldSide: '#2458ad', main: '#b8283a', outfield: '#2d7a42', upperY: 11, upperDeg: 62, bands: [[118, '#2458ad'], [84, '#e0702a']] }, // 네이비 · 블루 · 오렌지 · 레드 · 그린석
    },
    fenceAds: {
      letters: { wall: '#1c2642', gap: 1.8, y0: 0.75, h: 1.05 },
      wallMaterial: 'wall_padding',
      backstopMaterial: 'wall_padding2',
      hideMaterials: ['AmorePacificGroup', 'AsianaAirlines', 'CoWon', 'Crown_Confectionary', 'Hankook_Tires', 'HiteJinro'],
      dir: '/live3d/stadiums/sajik_original/fence_ads/',
      panelY0: 0.35,
      panelH: 1.9,
      ads: [
        'vad_01_haeseong_bank.jpg', 'vad_06_speed_motors.jpg', 'vad_03_cheongun_soda.jpg', 'vad_08_bexon_sports.jpg', 'vad_05_oceanlink_logistics.jpg',
        'vad_02_bluewave_mobile.jpg', 'vad_11_velos_mobility.jpg', 'vad_04_hanmaru_food.jpg', 'vad_09_nexora_energy.jpg', 'vad_12_rexon_sports.jpg',
        'vad_07_nexonic_sports.jpg', 'vad_10_nexora_tech.jpg', 'vad_13_vantis_sports.jpg', 'vad_14_vextron_tech.jpg',
      ],
    },
  },
};

// 인천 익스플로러스 스타디움(문학 야구장): 사용자 제공 원본 모델 'Munhak Baseball Stadium.obj' 를 그대로 직접 로드 (변환·재제작 없음)
//  원본 좌표 = 홈플레이트 원점 · 1루선 +X · 3루선 -Z → Y 축 +45도 회전(Transform)만으로 중견수 = -Z
const INCHEON_ORIGINAL: ShellConfig = {
  file: 'incheon_original',
  plate: [0, 0],
  rotDeg: 0,
  native: { lodFiles: ['incheon_original', 'incheon_original', 'incheon_original'] },
  bigboard: true,
  originalObj: {
    dir: 'incheon_original',
    obj: 'Munhak Baseball Stadium.obj',
    mtl: 'Munhak Baseball Stadium.mtl',
    rotYDeg: 45,
    hideMaterials: [
      'Baseball_grass', 'Groundcover_Sand_Smooth1', 'home_plate1', 'pitchingrubber',
      'image_qv', 'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_46810295',
    ],
    ledMaterial: 'SK0455web',
    textureOverrides: {
      sk_wyverns: '/logos/hd/SK.png',
      Home_Dugout: 'Munhak Baseball Stadium_Textures/Home_Dugout.png',
      Away_Dugout: 'Munhak Baseball Stadium_Textures/Away_Dugout.png',
      banner1: 'Munhak Baseball Stadium_Textures/banner1.png',
      banner2: 'Munhak Baseball Stadium_Textures/banner2.png',
      '1200pxSK_Hynixsvg': 'Munhak Baseball Stadium_Textures/1200pxSK_Hynixsvg.png',
      outfieldtarps: 'Munhak Baseball Stadium_Textures/outfieldtarps.png',
      LG: 'Munhak Baseball Stadium_Textures/LG.png',
      Oriental_Brewing_company: 'Munhak Baseball Stadium_Textures/Oriental_Brewing_company.png',
      AmorePacificGroup: 'Munhak Baseball Stadium_Textures/AmorePacificGroup.png',
      Crown_Confectionary: 'Munhak Baseball Stadium_Textures/Crown_Confectionary.png',
      Samyang: 'Munhak Baseball Stadium_Textures/Samyang.png',
    },
    cutoutMaterials: ['Material18', 'Material33'],
    invisibleMaterials: ['skyline_day'],
    seatSurfaces: {
      slope: ['crowd_new_1', 'crowd_new_2', 'Crowd_new_3'],
      flat: [],
      palette: { upper: '#c8102e', behindHome: '#13254d', infieldSide: '#a61229', main: '#2b6e3f' },
    },
    fenceAds: {
      letters: { wall: '#14342a', gap: 2, y0: 0.75, h: 1.05 },
      boards: [{ deg: -15.8, r: 137, y: 19.2, w: 11, stack: 3 }, { deg: 15.8, r: 137, y: 19.2, w: 11, stack: 3 }],
      wallMaterial: 'wall_padding',
      backstopMaterial: 'wall_padding2',
      hideMaterials: ['OutfieldAd1', 'OutfieldAd2', 'OutfieldAd3', 'KEPCO', 'HiteJinro', 'Samsung'],
      dir: '/live3d/stadiums/sajik_original/fence_ads/',
      panelY0: 0.35,
      panelH: 1.9,
      ads: [
        'vad_01_haeseong_bank.jpg', 'vad_06_speed_motors.jpg', 'vad_03_cheongun_soda.jpg', 'vad_08_bexon_sports.jpg', 'vad_05_oceanlink_logistics.jpg',
        'vad_02_bluewave_mobile.jpg', 'vad_11_velos_mobility.jpg', 'vad_04_hanmaru_food.jpg', 'vad_09_nexora_energy.jpg', 'vad_12_rexon_sports.jpg',
        'vad_07_nexonic_sports.jpg', 'vad_10_nexora_tech.jpg', 'vad_13_vantis_sports.jpg', 'vad_14_vextron_tech.jpg',
      ],
    },
  },
};

// 서울 그리즐리 스타디움(잠실 · 그리즐리스 홈): 사용자 제공 원본 모델 'Jamsil_baseball_stadium.obj' 를 그대로 직접 로드 (변환·재제작 없음)
//  원본 좌표 = 홈플레이트 원점 · 1루선 +X · 3루선 -Z → Y 축 +45도 회전(Transform)만으로 중견수 = -Z
const JAMSIL_DOOSAN_ORIGINAL: ShellConfig = {
  file: 'jamsil_doosan_original',
  plate: [0, 0],
  rotDeg: 0,
  native: { lodFiles: ['jamsil_doosan_original', 'jamsil_doosan_original', 'jamsil_doosan_original'] },
  originalObj: {
    dir: 'jamsil_doosan_original',
    obj: 'Jamsil_baseball_stadium.obj',
    mtl: 'Jamsil_baseball_stadium.mtl',
    rotYDeg: 45,
    hideMaterials: [
      'Baseball_grass', 'Groundcover_Sand_Smooth1', 'home_plate1', 'home_plate2', 'pitchingrubber', 'pitchingrubber1',
      'image_qv', 'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_46810295',
      'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_1',
    ],
    ledMaterial: 'videoboard1',
    textureOverrides: {
      doosan_bears: '/logos/hd/OB.png',
      Home_Dugout: 'Jamsil_baseball_stadium_Textures/Home_Dugout.png',
      Away_Dugout: 'Jamsil_baseball_stadium_Textures/Away_Dugout.png',
      OutfieldAd1: 'Jamsil_baseball_stadium_Textures/OutfieldAd1.png',
      LG: 'Jamsil_baseball_stadium_Textures/LG.png',
    },
    invisibleMaterials: ['skyline_day'],
    seatSurfaces: {
      slope: ['crowd_new_1', 'crowd_new_2', 'Crowd_new_3'],
      flat: [],
      palette: { upper: '#24407c', behindHome: '#1b2f63', infieldSide: '#2458ad', main: '#b8283a', outfield: '#2d7a42', upperY: 11, upperDeg: 62, bands: [[118, '#2458ad'], [84, '#e0702a']] }, // 네이비 · 블루 · 오렌지 · 레드 · 그린석
    },
    fenceAds: {
      letters: { wall: '#1c2642', gap: 1.8, y0: 0.75, h: 1.05 },
      wallMaterial: 'wall_padding',
      backstopMaterial: 'wall_padding2',
      hideMaterials: ['AmorePacificGroup', 'AsianaAirlines', 'CoWon', 'Crown_Confectionary', 'Hankook_Tires', 'HiteJinro'],
      dir: '/live3d/stadiums/sajik_original/fence_ads/',
      panelY0: 0.35,
      panelH: 1.9,
      ads: [
        'vad_01_haeseong_bank.jpg', 'vad_06_speed_motors.jpg', 'vad_03_cheongun_soda.jpg', 'vad_08_bexon_sports.jpg', 'vad_05_oceanlink_logistics.jpg',
        'vad_02_bluewave_mobile.jpg', 'vad_11_velos_mobility.jpg', 'vad_04_hanmaru_food.jpg', 'vad_09_nexora_energy.jpg', 'vad_12_rexon_sports.jpg',
        'vad_07_nexonic_sports.jpg', 'vad_10_nexora_tech.jpg', 'vad_13_vantis_sports.jpg', 'vad_14_vextron_tech.jpg',
      ],
    },
  },
};

const SHELLS: Record<string, ShellConfig> = {
  lg: JAMSIL_LG_ORIGINAL,
  doosan: JAMSIL_DOOSAN_ORIGINAL,
  // 서울 가디언즈 스타디움(고척 스카이돔): 사용자 제공 원본 모델 'Gocheok Sykdome.obj' 를 그대로 직접 로드 (변환·재제작 없음)
  //  원본 좌표 = 홈플레이트 원점 · 1루선 +X · 3루선 -Z → Y 축 +45도 회전(Transform)만으로 중견수 = -Z
  kiwoom: {
    file: 'gocheok_original',
    plate: [0, 0],
    rotDeg: 0,
    native: { lodFiles: ['gocheok_original', 'gocheok_original', 'gocheok_original'] },
    originalObj: {
      dir: 'gocheok_original',
      obj: 'Gocheok Sykdome.obj',
      mtl: 'Gocheok Sykdome.mtl',
      rotYDeg: 45,
      hideMaterials: [
        'artificialturf3', 'Groundcover_Sand_Smooth1', 'home_plate1', 'home_plate2', 'pitchingrubber', 'pitchingrubber1',
        'image_qv', 'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_46810295',
        'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_1',
      ],
      ledMaterial: 'videoboard_main',
      // 원본은 지붕 가운데가 뚫려 있음 → 공개 사진을 보고 막 지붕·천장 철골·조명·좌우 대형 화면을 지음 (작은 원본 화면 둘은 대체)
      domeRoof: { cladding: 'metal_cladding_1', hide: ['videoboard1', 'videoboard2'] },
      trimRoof: { materials: ['staging2'], deg: 181, y: 40 }, // 지붕 가운데를 막고 있던 검은 판
      textureOverrides: {
        kiwoom_heroes2: '/logos/hd/WO.png',
        Home_Dugout: 'Gocheok Sykdome_Textures/Home_Dugout.png',
        Away_Dugout: 'Gocheok Sykdome_Textures/Away_Dugout.png',
        banner1: 'Gocheok Sykdome_Textures/banner1.png',
        videoboard1: 'Gocheok Sykdome_Textures/videoboard1.png',
        videoboard2: 'Gocheok Sykdome_Textures/videoboard2.png',
      },
      cutoutMaterials: ['Material18'],
      seatSurfaces: {
        slope: ['crowd_new_1', 'crowd_new_2', 'Crowd_new_3'],
        flat: [],
        palette: { upper: '#8fb4c6', behindHome: '#6f98ad', infieldSide: '#84abbe', main: '#8fb4c6' }, // 사진의 하늘빛 좌석
      },
      fenceAds: {
        letters: { wall: '#1d2b4e', gap: 9, y0: 1.2, h: 1.25 },
        wallMaterial: 'WallPadding4',
        backstopMaterial: 'WallPadding4',
        hideMaterials: ['LG', 'Nongheim', 'Samsung', 'Samick', 'AmorePacificGroup', 'HiteJinro', 'Hankook_Tires'],
        dir: '/live3d/stadiums/sajik_original/fence_ads/',
        panelY0: 0.5,
        panelH: 2.5,
        ads: [
          'vad_01_haeseong_bank.jpg', 'vad_06_speed_motors.jpg', 'vad_03_cheongun_soda.jpg', 'vad_08_bexon_sports.jpg', 'vad_05_oceanlink_logistics.jpg',
          'vad_02_bluewave_mobile.jpg', 'vad_11_velos_mobility.jpg', 'vad_04_hanmaru_food.jpg', 'vad_09_nexora_energy.jpg', 'vad_12_rexon_sports.jpg',
          'vad_07_nexonic_sports.jpg', 'vad_10_nexora_tech.jpg', 'vad_13_vantis_sports.jpg', 'vad_14_vextron_tech.jpg',
        ],
      },
    },
  },
  // 대전 호크스 스타디움(새 야구장): 공개 제원·사진을 따라 코드로 지은 모델 (우측 8m 유리벽 · 복층 불펜 · 인피니티 풀)
  hanwha: {
    file: 'daejeon_park',
    plate: [0, 0],
    rotDeg: 0,
    native: { lodFiles: ['daejeon_park@0', 'daejeon_park@1', 'daejeon_park@2'] },
    builder: 'daejeon',
    sajikBoard: true,
  },
  // (보관) 예전 대전 한밭야구장 — 지금은 어느 구단도 쓰지 않음. 사용자 제공 원본 모델 'Daejon Hanbat Baseball Stadium.obj' 를 그대로 직접 로드 (변환·재제작 없음)
  //  원본 좌표 = 홈플레이트 원점 · 1루선 +X · 3루선 -Z → Y 축 +45도 회전(Transform)만으로 중견수 = -Z
  hanbat: {
    file: 'daejeon_original',
    plate: [0, 0],
    rotDeg: 0,
    native: { lodFiles: ['daejeon_original', 'daejeon_original', 'daejeon_original'] },
    originalObj: {
      dir: 'daejeon_original',
      obj: 'Daejon Hanbat Baseball Stadium.obj',
      mtl: 'Daejon Hanbat Baseball Stadium.mtl',
      rotYDeg: 45,
      hideMaterials: [
        'Baseball_grass', 'Groundcover_Sand_Smooth1', 'home_plate1', 'home_plate2', 'pitchingrubber', 'pitchingrubber1',
        'image_qv', 'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_46810295',
        'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_1',
      ],
      ledMaterial: 'videoboard',
      textureOverrides: {
        hanwha_eagles: '/logos/hd/HH.png',
        Home_Dugout: 'Daejon Hanbat Baseball Stadium_Textures/Home_Dugout.png',
        Away_Dugout: 'Daejon Hanbat Baseball Stadium_Textures/Away_Dugout.png',
        banner1: 'Daejon Hanbat Baseball Stadium_Textures/banner1.png',
        scoreboard: 'Daejon Hanbat Baseball Stadium_Textures/scoreboard.jpg',
        F9145201FFE404ABCC01758018A50EDlogo: 'Daejon Hanbat Baseball Stadium_Textures/F9145201FFE404ABCC01758018A50EDlogo.png',
        Samsung: 'Daejon Hanbat Baseball Stadium_Textures/Samsung.png',
        LG: 'Daejon Hanbat Baseball Stadium_Textures/LG.png',
        KEPCO: 'Daejon Hanbat Baseball Stadium_Textures/KEPCO.png',
        KoreanTobaccoGinseng: 'Daejon Hanbat Baseball Stadium_Textures/KoreanTobaccoGinseng.png',
        HiteJinro: 'Daejon Hanbat Baseball Stadium_Textures/HiteJinro.png',
        Oriental_Brewing_company: 'Daejon Hanbat Baseball Stadium_Textures/Oriental_Brewing_company.png',
      },
      cutoutMaterials: ['Material18', 'Metal_Truss', 'OriolePark_UpperBrace12'],
      invisibleMaterials: ['skyline_day'],
      seatSurfaces: {
        slope: ['crowd_new_1', 'crowd_new_2', 'Crowd_new_3'],
        flat: [],
        palette: { upper: '#b84d12', behindHome: '#24201e', infieldSide: '#d95c16', main: '#2f753e' },
      },
      fenceAds: {
        wallMaterial: 'wall_padding',
        backstopMaterial: 'wall_padding2',
        hideMaterials: ['AsianaAirlines', 'Hyundai'],
        dir: '/live3d/stadiums/sajik_original/fence_ads/',
        panelY0: 0.45,
        panelH: 2.3,
        ads: [
          'vad_01_haeseong_bank.jpg', 'vad_06_speed_motors.jpg', 'vad_03_cheongun_soda.jpg', 'vad_08_bexon_sports.jpg', 'vad_05_oceanlink_logistics.jpg',
          'vad_02_bluewave_mobile.jpg', 'vad_11_velos_mobility.jpg', 'vad_04_hanmaru_food.jpg', 'vad_09_nexora_energy.jpg', 'vad_12_rexon_sports.jpg',
          'vad_07_nexonic_sports.jpg', 'vad_10_nexora_tech.jpg', 'vad_13_vantis_sports.jpg', 'vad_14_vextron_tech.jpg',
        ],
      },
    },
  },
  // 창원 랩터스 스타디움(랩터스 파크): 사용자 제공 원본 모델 'Changwon NC Park.obj' 를 그대로 직접 로드 (변환·재제작 없음)
  //  원본 좌표 = 홈플레이트 원점 · 1루선 +X · 3루선 -Z → Y 축 +45도 회전(Transform)만으로 중견수 = -Z
  nc: {
    file: 'changwon_original',
    plate: [0, 0],
    rotDeg: 0,
    native: { lodFiles: ['changwon_original', 'changwon_original', 'changwon_original'] },
    originalObj: {
      dir: 'changwon_original',
      obj: 'Changwon NC Park.obj',
      mtl: 'Changwon NC Park.mtl',
      rotYDeg: 45,
      hideMaterials: [
        'artificialturf1', 'Groundcover_Sand_Smooth1', 'home_plate1', 'home_plate2', 'pitchingrubber', 'pitchingrubber1', 'Material18',
        'image_qv', 'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_46810295',
        'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_1',
      ],
      ledMaterial: 'videoboard',
      textureOverrides: {
        nc_dinos: '/logos/hd/NC.png',
        Outfield_Sign: 'Changwon NC Park_Textures/Outfield_Sign.png',
        videoboard2: 'Changwon NC Park_Textures/videoboard2.png',
        Home_Dugout: 'Changwon NC Park_Textures/Home_Dugout.png',
        Away_Dugout: 'Changwon NC Park_Textures/Away_Dugout.png',
        banner1: 'Changwon NC Park_Textures/banner1.png',
      },
      invisibleMaterials: ['skyline_day'],
      seatSurfaces: {
        slope: ['Crowd_new_3'],
        flat: ['crowd_new_2'],
        palette: { upper: '#24467c', behindHome: '#17305c', infieldSide: '#b8944a', main: '#2d5a3b' },
      },
      fenceAds: {
        letters: { wall: '#1b2746', gap: 1.6, y0: 0.75, h: 1.05, ink: '#f6e9b8' },
        boards: [{ deg: -42, r: 106.5, y: 5, w: 6.6, stack: 1 }, { deg: -38.2, r: 106.5, y: 5, w: 6.6, stack: 1 }, { deg: -34.4, r: 107, y: 5, w: 6.6, stack: 1 }],
        wallMaterial: 'wall_padding',
        backstopMaterial: 'wall_padding2',
        hideMaterials: ['OutfieldAd1', 'OutfieldAd2', 'OutfieldAd3', 'CoWon', 'KEPCO2', 'AsianaAirlines'],
        dir: '/live3d/stadiums/sajik_original/fence_ads/',
        panelY0: 0.35,
        panelH: 1.9,
        ads: [
          'vad_01_haeseong_bank.jpg', 'vad_06_speed_motors.jpg', 'vad_03_cheongun_soda.jpg', 'vad_08_bexon_sports.jpg', 'vad_05_oceanlink_logistics.jpg',
          'vad_02_bluewave_mobile.jpg', 'vad_11_velos_mobility.jpg', 'vad_04_hanmaru_food.jpg', 'vad_09_nexora_energy.jpg', 'vad_12_rexon_sports.jpg',
          'vad_07_nexonic_sports.jpg', 'vad_10_nexora_tech.jpg', 'vad_13_vantis_sports.jpg', 'vad_14_vextron_tech.jpg',
        ],
      },
    },
  },
  // 부산 사직야구장: 사용자 제공 원본 모델 'Busan Sajik Baseball Stadium.obj' 를 그대로 직접 로드 (변환·재제작 없음)
  //  원본 좌표 = 홈플레이트 원점 · 1루선 +X · 3루선 -Z → Y 축 +45도 회전(Transform)만으로 중견수 = -Z
  lotte: {
    file: 'sajik_original',
    plate: [0, 0],
    rotDeg: 0,
    native: { lodFiles: ['sajik_original', 'sajik_original', 'sajik_original'] },
    sajikBoard: true,
    originalObj: {
      dir: 'sajik_original',
      obj: 'Busan Sajik Baseball Stadium.obj',
      mtl: 'Busan Sajik Baseball Stadium.mtl',
      rotYDeg: 45,
      hideMaterials: [
        'Baseball_grass', 'Groundcover_Sand_Smooth1', 'home_plate1', 'home_plate2', 'pitchingrubber', 'pitchingrubber1', 'Material18',
        'image_qv', 'Concrete5_day', 'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_46810295',
        'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_1',
      ],
      // 구단 로고 & 외야/전광판 실제 기업·구단 광고 일괄 가상 브랜드 교체
      ledMaterial: 'videoboard',
      textureOverrides: {
        lotte_giants: '/logos/hd/LT.png',
        '53879245_340120503298158_2493539893914344849_n': 'scoreboard_flank_titans.png',
        CoWon: 'fence_ads/vad_01_haeseong_bank.jpg',
        Samyang: 'fence_ads/vad_04_hanmaru_food.jpg',
        OutfieldAd3: 'fence_ads/vad_06_speed_motors.jpg',
        OutfieldAd4: 'fence_ads/vad_08_bexon_sports.jpg',
        HTB: 'fence_ads/vad_02_bluewave_mobile.jpg',
        LG: 'fence_ads/vad_10_nexora_tech.jpg',
        Hyundai: 'fence_ads/vad_11_velos_mobility.jpg',
        Oriental_Brewing_company: 'fence_ads/vad_03_cheongun_soda.jpg',
        KEPCO: 'fence_ads/vad_09_nexora_energy.jpg',
        SK: 'fence_ads/vad_14_vextron_tech.jpg',
      },
      // 관중석: 원본 관중 그림 면(Crowd_new_3 경사 · crowd_new_2 평면 — 원본 MTL 은 OOTP 실행 폴더 텍스처를 가리켜 비어 있음) 위에
      //  3D 좌석 배치 (초록 기본 · 2층 내야 주황 · 본부석 파랑/빨강)
      seatSurfaces: { slope: ['Crowd_new_3'], flat: ['crowd_new_2'] },
      // 홈(1루) 더그아웃 지붕: 원본 주황 바탕·검은 글씨·로고 → 검정 바탕·흰 글씨 (로고는 지붕 끝에서 잘려 보여 넣지 않음)
      dugoutBanner: { material: 'Home_Dugout', text: 'BUSAN TITANS' },
      // 전광판 위: 은색 BUSAN TITANS 간판 · T 방패 엠블럼 · 시계 · 철탑 꼭대기 빨간 항공등
      scoreboardCrown: { text: 'BUSAN TITANS' },
      // 경기장 뒤 배경(skyline_day): 사진의 투명한 하늘 부분이 검은 벽처럼 그려지던 문제 → 투명 부분을 잘라 하늘이 보이게
      cutoutMaterials: ['skyline_day'],
      // 경기장 외벽·바깥 바닥: 사용자 제공 사직야구장 외관 사진 (반복 배율 = 원본 UV 1칸 실제 길이 ÷ 사진 한 장 실제 크기)
      retexture: [
        { material: 'Brick4_day', file: 'exterior/facade.jpg', repeat: [0.28, 0.67], offset: [0, 0.067] }, // 위쪽 콘크리트 외벽 (높이 한 장)
        { material: 'first_base_entrance', file: 'exterior/entrance_band.jpg', repeat: [0.7, 3.33] }, // 아래 출입구 띠: 정문·셔터·펜스
        { material: 'FloorMasonry1_day', file: 'exterior/paving.jpg', repeat: [1.18, 3.3] }, // 광장 보도블록
        { material: 'Blacktop_New', file: 'exterior/asphalt.jpg', repeat: [1.45, 4.4] }, // 도로 아스팔트
        // 경기장 뒤 배경: 사용자 제공 사직 주변 풍경(산·아파트·시가지·숲·하늘), 사진 하늘은 위로 갈수록 투명 → 게임 하늘과 이어짐. 원본 UV 가 사진의 81%×72% 만 써서 그만큼 확대
        { material: 'skyline_day', file: 'exterior/skyline.webp', repeat: [1.235, 1.389] },
      ],
      // 외야·백스톱 담장 광고판: 사용자 제공 가상 광고 14종 (scripts/virtual-league/generateStadiumAds.mjs · 실제 기업 광고 없음)
      fenceAds: {
        letters: { wall: '#14352c', gap: 3, y0: 1.5, h: 1.4 },
        wallMaterial: 'wall_padding',
        backstopMaterial: 'wall_padding2', // 포수·심판 뒤 백스톱 담장 (홈에서 약 23m)
        hideMaterials: ['OutfieldAd1', 'OutfieldAd2'],
        dir: 'fence_ads/',
        ads: [
          'vad_01_haeseong_bank.jpg', 'vad_06_speed_motors.jpg', 'vad_03_cheongun_soda.jpg', 'vad_08_bexon_sports.jpg', 'vad_05_oceanlink_logistics.jpg',
          'vad_02_bluewave_mobile.jpg', 'vad_11_velos_mobility.jpg', 'vad_04_hanmaru_food.jpg', 'vad_09_nexora_energy.jpg', 'vad_12_rexon_sports.jpg',
          'vad_07_nexonic_sports.jpg', 'vad_10_nexora_tech.jpg', 'vad_13_vantis_sports.jpg', 'vad_14_vextron_tech.jpg',
        ],
      },
    },
  },
  ssg: INCHEON_ORIGINAL,
  // 광주 팬서스 스타디움(챔피언스 필드): 사용자 제공 원본 모델 'Gwangju-Kia Champions Field.obj' 를 그대로 직접 로드 (변환·재제작 없음)
  //  원본 좌표 = 홈플레이트 원점 · 1루선 +X · 3루선 -Z → Y 축 +45도 회전(Transform)만으로 중견수 = -Z
  kia: {
    file: 'gwangju_original',
    plate: [0, 0],
    rotDeg: 0,
    native: { lodFiles: ['gwangju_original', 'gwangju_original', 'gwangju_original'] },
    originalObj: {
      dir: 'gwangju_original',
      obj: 'Gwangju-Kia Champions Field.obj',
      mtl: 'Gwangju-Kia Champions Field.mtl',
      rotYDeg: 45,
      hideMaterials: [
        'Baseball_grass', 'Groundcover_Sand_Smooth1', 'home_plate1', 'home_plate2', 'pitchingrubber', 'pitchingrubber1',
        'image_qv', 'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_46810295',
        'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_1',
      ],
      ledMaterial: 'vidoeboard',
      textureOverrides: {
        kia_tigers: '/logos/hd/HT.png',
        Home_Dugout: 'Gwangju-Kia Champions Field_Textures/Home_Dugout.png',
        Away_Dugout: 'Gwangju-Kia Champions Field_Textures/Away_Dugout.png',
        banner1: 'Gwangju-Kia Champions Field_Textures/banner1.png',
        '580b57fcd9996e24bc43c485': 'Gwangju-Kia Champions Field_Textures/580b57fcd9996e24bc43c485.png',
      },
      cutoutMaterials: ['Material18', 'Metal_Truss'],
      invisibleMaterials: ['skyline_day'],
      seatSurfaces: {
        slope: ['Crowd_new_3'],
        flat: ['crowd_new_2'],
        palette: { upper: '#a01c2c', behindHome: '#8a1826', infieldSide: '#b3202f', main: '#b3202f', outfield: '#2b6b3f' }, // 내야 전체가 빨간 좌석, 외야는 잔디석 색
      },
      fenceAds: {
        letters: { wall: '#17382f', gap: 5.5, y0: 0.85, h: 1.1 },
        backstop: { h: 1.5 },
        wallMaterial: 'wall_padding',
        backstopMaterial: 'wall_padding2',
        hideMaterials: ['OutfieldAd1', 'OutfieldAd2', 'KEPCO', 'KoreanTobaccoGinseng', 'Samsung'],
        dir: '/live3d/stadiums/sajik_original/fence_ads/',
        panelY0: 0.35,
        panelH: 1.9,
        ads: [
          'vad_01_haeseong_bank.jpg', 'vad_06_speed_motors.jpg', 'vad_03_cheongun_soda.jpg', 'vad_08_bexon_sports.jpg', 'vad_05_oceanlink_logistics.jpg',
          'vad_02_bluewave_mobile.jpg', 'vad_11_velos_mobility.jpg', 'vad_04_hanmaru_food.jpg', 'vad_09_nexora_energy.jpg', 'vad_12_rexon_sports.jpg',
          'vad_07_nexonic_sports.jpg', 'vad_10_nexora_tech.jpg', 'vad_13_vantis_sports.jpg', 'vad_14_vextron_tech.jpg',
        ],
      },
    },
  },
  // 수원 소서러스 스타디움(소서러스 필드): 사용자 제공 원본 모델 'Suwon Baseball Stadium.obj' 를 그대로 직접 로드 (변환·재제작 없음)
  //  원본 좌표 = 홈플레이트 원점 · 1루선 +X · 3루선 -Z → Y 축 +45도 회전(Transform)만으로 중견수 = -Z
  kt: {
    file: 'suwon_original',
    plate: [0, 0],
    rotDeg: 0,
    native: { lodFiles: ['suwon_original', 'suwon_original', 'suwon_original'] },
    originalObj: {
      dir: 'suwon_original',
      obj: 'Suwon Baseball Stadium.obj',
      mtl: 'Suwon Baseball Stadium.mtl',
      rotYDeg: 45,
      hideMaterials: [
        'Baseball_grass', 'artificialturf3', 'Groundcover_Sand_Smooth1', 'home_plate1', 'home_plate2', 'pitchingrubber', 'pitchingrubber1',
        'image_qv', 'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_46810295',
        'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_1',
      ],
      ledMaterial: 'videoboard',
      textureOverrides: {
        kt_whiz: '/logos/hd/KT.png',
        Home_Dugout: 'Suwon Baseball Stadium_Textures/Home_Dugout.png',
        Away_Dugout: 'Suwon Baseball Stadium_Textures/Away_Dugout.png',
        banner1: 'Suwon Baseball Stadium_Textures/banner1.png',
        banner2: 'Suwon Baseball Stadium_Textures/banner2.png',
        Outfield_Sign: 'Suwon Baseball Stadium_Textures/Outfield_Sign.png',
        outfieldsign_day: 'Suwon Baseball Stadium_Textures/outfieldsign_day.png',
        HTB: 'Suwon Baseball Stadium_Textures/HTB.png',
        Hyundai: 'Suwon Baseball Stadium_Textures/Hyundai.png',
        Samsung: 'Suwon Baseball Stadium_Textures/Samsung.png',
        Oriental_Brewing_company: 'Suwon Baseball Stadium_Textures/Oriental_Brewing_company.png',
        Nongheim: 'Suwon Baseball Stadium_Textures/Nongheim.png',
      },
      cutoutMaterials: ['outfieldsign_day', 'Material18'],
      invisibleMaterials: ['skyline_day'],
      seatSurfaces: {
        slope: ['Crowd_new_3'],
        flat: ['crowd_new_2'],
        palette: { upper: '#a62b35', behindHome: '#27427e', infieldSide: '#c92f3a', main: '#c92f3a' }, // 사진의 빨간 좌석 (홈 뒤는 파란 테이블석)
      },
      // 실제 지붕은 홈 뒤쪽만 덮음 → 내야 끝쪽 지붕을 걷어내고 지붕 뒤 조명탑을 세움
      trimRoof: { materials: ['MetalPanel3_day'], deg: 112, y: 26 },
      lightTowers: [-150, -112, 112, 150].map((deg) => ({ deg, r: 97, y0: 0, y1: 52 })),
      fenceAds: {
        letters: { wall: '#1a2440', gap: 3.2, y0: 0.75, h: 1.05 },
        backstop: { h: 1.5 }, // 보도된 높이 약 1.5m
        wallMaterial: 'wall_padding',
        backstopMaterial: 'wall_padding2',
        hideMaterials: ['AsianaAirlines', 'LG', 'Samick'],
        dir: '/live3d/stadiums/sajik_original/fence_ads/',
        panelY0: 0.35,
        panelH: 1.9,
        ads: [
          'vad_01_haeseong_bank.jpg', 'vad_06_speed_motors.jpg', 'vad_03_cheongun_soda.jpg', 'vad_08_bexon_sports.jpg', 'vad_05_oceanlink_logistics.jpg',
          'vad_02_bluewave_mobile.jpg', 'vad_11_velos_mobility.jpg', 'vad_04_hanmaru_food.jpg', 'vad_09_nexora_energy.jpg', 'vad_12_rexon_sports.jpg',
          'vad_07_nexonic_sports.jpg', 'vad_10_nexora_tech.jpg', 'vad_13_vantis_sports.jpg', 'vad_14_vextron_tech.jpg',
        ],
      },
    },
  },
  // 대구 레오스 스타디움(레오스 파크): 사용자 제공 원본 모델 'Daegu Samsung Lions Park.obj' 를 그대로 직접 로드 (변환·재제작 없음)
  //  원본 좌표 = 홈플레이트 원점 · 1루선 +X · 3루선 -Z → Y 축 +45도 회전(Transform)만으로 중견수 = -Z
  samsung: {
    file: 'daegu_original',
    plate: [0, 0],
    rotDeg: 0,
    native: { lodFiles: ['daegu_original', 'daegu_original', 'daegu_original'] },
    originalObj: {
      dir: 'daegu_original',
      obj: 'Daegu Samsung Lions Park.obj',
      mtl: 'Daegu Samsung Lions Park.mtl',
      rotYDeg: 45,
      hideMaterials: [
        'Baseball_grass', 'Groundcover_Sand_Smooth1', 'home_plate1', 'home_plate2', 'pitchingrubber', 'pitchingrubber1', 'Material4',
        'image_qv', 'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_46810295',
        'line_to_first_base_fresh_chalk_gravel_ready_nights_softball_game_1',
      ],
      ledMaterial: 'videoboard',
      textureOverrides: {
        samsung_lions: '/logos/hd/SS.png',
        Samsung: 'Daegu Samsung Lions Park_Textures/Samsung.png',
        Home_Dugout: 'Daegu Samsung Lions Park_Textures/Home_Dugout.png',
        Away_Dugout: 'Daegu Samsung Lions Park_Textures/Away_Dugout.png',
        banner1: 'Daegu Samsung Lions Park_Textures/banner1.png',
        OutfieldAd1: 'Daegu Samsung Lions Park_Textures/OutfieldAd1.png',
        KEPCO2: 'Daegu Samsung Lions Park_Textures/KEPCO2.png',
        download: 'Daegu Samsung Lions Park_Textures/download.png',
        Oriental_Brewing_company: 'Daegu Samsung Lions Park_Textures/Oriental_Brewing_company.png',
      },
      cutoutMaterials: ['skyline_day'],
      seatSurfaces: {
        slope: ['Crowd_new_3'],
        flat: ['crowd_new_2'],
        palette: { upper: '#1c4fa8', behindHome: '#0f2f6e', infieldSide: '#2a6ad4', main: '#1e5099', outfield: '#2a9d98' }, // 외야는 청록 좌석
      },
      lightTowers: [-152, -118, 118, 152].map((deg) => ({ deg, r: 76, y0: 33.5, y1: 53 })),
      deckRibbon: { material: 'banner1', y: 18.8, h: 1.5, from: 82, to: 278, text: '대구에 오신 것을 환영합니다', color: '#1b4fa8' },
      fenceAds: {
        letters: { wall: '#1e2b49', gap: 2.4, y0: 1.1, h: 1.15 },
        wallMaterial: 'wall_padding',
        backstopMaterial: 'wall_padding2',
        hideMaterials: ['AsianaAirlines', 'KoreanTobaccoGinseng', 'SK', 'Crown_Confectionary'],
        dir: '/live3d/stadiums/sajik_original/fence_ads/',
        panelY0: 0.7,
        panelH: 2.3,
        ads: [
          'vad_01_haeseong_bank.jpg', 'vad_06_speed_motors.jpg', 'vad_03_cheongun_soda.jpg', 'vad_08_bexon_sports.jpg', 'vad_05_oceanlink_logistics.jpg',
          'vad_02_bluewave_mobile.jpg', 'vad_11_velos_mobility.jpg', 'vad_04_hanmaru_food.jpg', 'vad_09_nexora_energy.jpg', 'vad_12_rexon_sports.jpg',
          'vad_07_nexonic_sports.jpg', 'vad_10_nexora_tech.jpg', 'vad_13_vantis_sports.jpg', 'vad_14_vextron_tech.jpg',
        ],
      },
    },
  },
  // 서울 잠실야구장: LG(서울 듀오스)·두산(서울 그리즐리스) 모두 사용자 제공 원본 모델 'Jamsil_baseball_stadium.obj' 직접 로드 (2027~ 전 시즌 동일)
  jamsil_lg: JAMSIL_LG_ORIGINAL,
  jamsil_doosan: JAMSIL_DOOSAN_ORIGINAL,
  // 2027~2031 시즌도 LG·두산 모두 각각의 원본 서울 스타디움 그대로 사용
  jamsil_alt_lg: JAMSIL_LG_ORIGINAL,
  jamsil_alt_doosan: JAMSIL_DOOSAN_ORIGINAL,
  // 인천 익스플로러스 스타디움(문학 야구장): 사용자 제공 원본 모델 'Munhak Baseball Stadium.obj' 직접 로드 (초대형 빅보드 포함)
  ssg_landers: INCHEON_ORIGINAL,
};

/**
 * 구장 이름(+홈 구단·시즌) → 모델 키. 제2구장·중립·신생 구단 구장은 null (절차 관중석)
 * 잠실: 홈팀(LG/두산)별 원본 모델 사용.
 */
export function stadiumShellKey(stadiumName: string, homeTeamId: string, season?: number): string | null {
  const n = stadiumNameForShellMatch(stadiumName);
  if (stadiumName.includes('그리즐리')) return 'jamsil_doosan';
  if (stadiumName.includes('듀오스')) return 'jamsil_lg';
  if (n.includes('잠실')) return `${isJamsilAltParkSeason(season) ? 'jamsil_alt' : 'jamsil'}_${homeTeamId === '두산' ? 'doosan' : 'lg'}`;
  if (n.includes('고척')) return 'kiwoom';
  if (n.includes('한화생명') || n.includes('대전')) return 'hanwha';
  if (n.includes('창원NC') || n.includes('창원엔씨')) return 'nc';
  if (n.includes('사직')) return 'lotte';
  if (n.includes('랜더스필드') || n.includes('문학') || n.includes('인천')) return 'ssg_landers';
  if (n.includes('챔피언스필드') && n.includes('광주')) return 'kia';
  if (n.includes('위즈파크') || n.includes('수원')) return 'kt';
  if (n.includes('라이온즈파크') || n.includes('대구')) return 'samsung';
  // 사용자가 에디터·구장관리에서 구장명을 자유롭게 수정한 경우에도 제2구장·중립 구장이 아니면 홈 구단의 기본 3D 구장 모델 유지
  const isSecondaryOrNeutral = /(제2|포항|울산|청주|군산|중립|올스타)/.test(n);
  if (!isSecondaryOrNeutral) {
    if (homeTeamId === 'LG' || homeTeamId === '두산') {
      return `${isJamsilAltParkSeason(season) ? 'jamsil_alt' : 'jamsil'}_${homeTeamId === '두산' ? 'doosan' : 'lg'}`;
    }
    const defaultShellByTeam: Record<string, string> = {
      키움: 'kiwoom',
      한화: 'hanwha',
      NC: 'nc',
      롯데: 'lotte',
      SSG: 'ssg_landers',
      KIA: 'kia',
      KT: 'kt',
      삼성: 'samsung',
    };
    if (defaultShellByTeam[homeTeamId]) return defaultShellByTeam[homeTeamId];
  }
  return null;
}

/** 실제 크기 구장 모델 여부 (그래픽 '낮음'에서도 가벼운 LOD 로 표시) */
/** 자체 제작 구장 모델 버전 (GLB 교체 시 올림) */
const NATIVE_SHELL_VERSION = 2;

/** 초대형 가로형 전광판(빅보드) 구장 여부 */
export function isSajikBoardShell(key: string | null): boolean {
  return Boolean(key && SHELLS[key]?.sajikBoard);
}

export function isBigboardShell(key: string | null): boolean {
  return Boolean(key && SHELLS[key]?.bigboard);
}

export function isNativeShell(key: string | null): boolean {
  return Boolean(key && SHELLS[key]?.native);
}

interface StadiumThemeJson {
  theme_id: string;
  baked_into_glb?: boolean;
  colors?: Record<string, string>;
  textures?: Record<string, string>;
}

/**
 * 잠실 홈팀 테마: stadiums/jamsil_theme/<theme>_stadium_theme.json 의 재질 이름(Theme_*)별 이미지·색으로 교체.
 * GLB 에 이미 구워진 테마(baked_into_glb)는 그대로 둔다.
 */
async function applyStadiumTheme(root: THREE.Object3D, theme: string): Promise<void> {
  const base = `${LIVE3D_ASSET_BASE}/stadiums/jamsil_theme/`;
  const res = await fetch(resolvePublicAssetUrl(`${base}${theme}_stadium_theme.json?v=${NATIVE_SHELL_VERSION}`));
  if (!res.ok) throw new Error(`theme ${theme}: ${res.status}`);
  const th = (await res.json()) as StadiumThemeJson;
  const mats = new Map<string, THREE.MeshStandardMaterial[]>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!m?.name?.startsWith('Theme_')) continue;
      const list = mats.get(m.name) ?? [];
      if (!list.includes(m as THREE.MeshStandardMaterial)) list.push(m as THREE.MeshStandardMaterial);
      mats.set(m.name, list);
    }
  });
  const loader = new THREE.TextureLoader();
  // GLB 에 이미 구워진 테마(baked_into_glb)는 이미지 교체 생략 (색은 sRGB 기준으로 항상 맞춤)
  await Promise.all(
    Object.entries(th.baked_into_glb ? {} : th.textures ?? {}).map(async ([name, rel]) => {
      const list = mats.get(name);
      if (!list) return;
      const tex = await loader.loadAsync(resolvePublicAssetUrl(`${base}${rel}?v=${NATIVE_SHELL_VERSION}`));
      // GLB 텍스처 규칙과 같게 (UV 위쪽 = v0 · sRGB · UV 반복)
      tex.flipY = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      for (const m of list) {
        if (m.map) m.map = tex;
        if (m.emissiveMap) m.emissiveMap = tex;
        m.needsUpdate = true;
      }
    })
  );
  for (const [name, hex] of Object.entries(th.colors ?? {})) {
    for (const m of mats.get(name) ?? []) {
      m.color?.set(hex);
      if (m.emissive && m.emissive.getHex() !== 0) m.emissive.set(hex);
    }
  }
}

/**
 * 원본 OBJ 직접 로드: MTLLoader 로 원본 재질·텍스처, OBJLoader 로 원본 메시를 그대로 불러오고
 * 방향만 바깥 그룹 Transform 으로 맞춘다. 로딩 결과(경로·성공 여부·메시 수·본 수·애니메이션 클립)를 콘솔에 출력.
 * 실패해도 다른 모델로 바꾸지 않고 원인을 콘솔 오류로 보고한다.
 */
function loadOriginalObj(o: NonNullable<ShellConfig['originalObj']>): Promise<THREE.Group> {
  const base = resolvePublicAssetUrl(`${LIVE3D_ASSET_BASE}/stadiums/${o.dir}/`);
  const objUrl = base + encodeURIComponent(o.obj);
  const mtlUrl = base + encodeURIComponent(o.mtl);
  return new Promise<THREE.Group>((res, rej) => {
    const mtl = new MTLLoader();
    mtl.setMaterialOptions({ wrap: THREE.RepeatWrapping });
    mtl.setPath(base);
    mtl.setResourcePath(base);
    mtl.load(
      encodeURIComponent(o.mtl),
      (materials) => {
        materials.preload();
        const obj = new OBJLoader();
        obj.setMaterials(materials);
        obj.load(
          objUrl,
          (model) => {
            // 원본 재질(Phong) → PBR. 배경 사진·전광판은 그대로 둠
            convertShellMaterials(model, new Set([...(o.cutoutMaterials ?? []), ...(o.ledMaterial ? [o.ledMaterial] : [])]));
            dressExterior(model, o.dir);
            const hide = new Set(o.hideMaterials);
            let meshes = 0;
            let bones = 0;
            model.traverse((c) => {
              if ((c as THREE.Bone).isBone) bones++;
              const m = c as THREE.Mesh;
              if (!m.isMesh) return;
              meshes++;
              if (Array.isArray(m.material)) {
                for (const mat of m.material) if (hide.has(mat.name)) mat.visible = false;
                return;
              }
              if (!hide.has(m.material.name)) return;
              // 게임 그라운드와 겹치는 원본 그라운드(잔디·흙·라인): 숨기지 않고 Transform 으로 8cm 아래에 둠.
              //  게임 그라운드가 있는 곳은 게임 그라운드가 덮고, 게임 그라운드 밖(더그아웃 앞·바닥 등)은 원본 잔디·흙이 그대로 보여 빈틈이 없음
              //  (마운드처럼 땅보다 높은 원본 면은 표시용 사본에서 지면 높이로 낮춰 게임 마운드를 뚫지 않게 · 원본 파일은 그대로)
              const g = m.geometry.clone();
              const P = g.getAttribute('position');
              for (let i = 0; i < P.count; i++) if (P.getY(i) > 0) P.setY(i, 0);
              P.needsUpdate = true;
              // 게임 그라운드 밖으로 보이는 원본 잔디·흙은 게임 그라운드와 같은 재질로 (색·예초 무늬가 이어짐)
              const groundTex = GROUND_MATCH[m.material.name];
              if (groundTex) {
                const fm = fieldMaterial(groundTex.url === GRASS_TEXTURE_URLS.dirt ? 'dirt' : 'grass');
                fm.name = m.material.name;
                m.material = fm;
                g.computeVertexNormals();
              }
              g.computeBoundingBox();
              g.computeBoundingSphere();
              m.geometry = g;
              m.position.y -= 0.08;
              // 멀리서도 게임 그라운드와 깊이가 겹쳐 번갈아 보이지 않도록(z-fighting) 깊이를 뒤로 크게 밀고, 게임 그라운드보다 먼저 그림
              const gm = m.material as THREE.Material;
              gm.polygonOffset = true;
              gm.polygonOffsetFactor = 6;
              gm.polygonOffsetUnits = 24;
              m.renderOrder = -1;
            });
            const overrides = o.textureOverrides ?? {};
            if (Object.keys(overrides).length) {
              const tl = new THREE.TextureLoader();
              model.traverse((c) => {
                const m = c as THREE.Mesh;
                if (!m.isMesh) return;
                for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
                  const url = overrides[mat.name];
                  if (!url) continue;
                  const tex = tl.load(url.startsWith('/') ? resolvePublicAssetUrl(url) : base + url.split('/').map(encodeURIComponent).join('/'));
                  tex.colorSpace = THREE.SRGBColorSpace;
                  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
                  const sm = mat as THREE.MeshPhongMaterial;
                  sm.map = tex;
                  sm.color.set(0xffffff);
                  sm.alphaTest = 0.5; // 로고 PNG 투명 부분만 잘라냄 (불투명 텍스처는 영향 없음)
                  sm.needsUpdate = true;
                  const customLogo = customShellLogo(url);
                  if (customLogo) applyCustomShellLogo(sm, customLogo);
                }
              });
            }
            if (o.scoreboardCrown) {
              let ledMesh: THREE.Mesh | null = null;
              model.traverse((c) => {
                const cm = c as THREE.Mesh;
                if (cm.isMesh && !Array.isArray(cm.material) && cm.material.name === o.ledMaterial) ledMesh = cm;
              });
              if (ledMesh) model.add(buildScoreboardCrown(model, ledMesh, shellClubText(o.scoreboardCrown.text), resolvePublicAssetUrl(getCustomTeamLogo('롯데') ?? '') || base + 'titans_emblem.png'));
            }
            if (o.retexture?.length) {
              const loader = new THREE.TextureLoader();
              const done = new Map<string, THREE.Texture>();
              model.traverse((c) => {
                const cm = c as THREE.Mesh;
                if (!cm.isMesh) return;
                for (const mat of Array.isArray(cm.material) ? cm.material : [cm.material]) {
                  const spec = o.retexture!.find((r) => r.material === mat.name);
                  if (!spec) continue;
                  let tx = done.get(spec.material);
                  if (!tx) {
                    tx = loader.load(base + spec.file);
                    tx.colorSpace = THREE.SRGBColorSpace;
                    tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
                    tx.repeat.set(spec.repeat[0], spec.repeat[1]);
                    if (spec.offset) tx.offset.set(spec.offset[0], spec.offset[1]);
                    tx.anisotropy = 8;
                    done.set(spec.material, tx);
                  }
                  const sm = mat as THREE.MeshPhongMaterial;
                  sm.map = tx;
                  sm.color?.set('#ffffff');
                  sm.needsUpdate = true;
                }
              });
            }
            if (o.cutoutMaterials?.length) {
              const cut = o.cutoutMaterials;
              model.traverse((c) => {
                const cm = c as THREE.Mesh;
                if (!cm.isMesh) return;
                for (const mat of Array.isArray(cm.material) ? cm.material : [cm.material]) {
                  if (!cut.includes(mat.name)) continue;
                  const bm = mat as THREE.MeshPhongMaterial;
                  // 사진 하늘이 위로 갈수록 투명해지므로 반투명 혼합 (가장 먼 배경이라 깊이 기록 안 함)
                  bm.alphaTest = 0.02;
                  bm.transparent = true;
                  bm.depthWrite = false;
                  bm.side = THREE.DoubleSide;
                  // 배경 밝기는 경기 조명을 따름 (낮 = 사진 그대로 · 노을·밤 = 어두워짐)
                  bm.fog = false;
                  bm.needsUpdate = true;
                }
              });
            }
            {
              // 원본 모델의 배경 판(사진·검은 산 그림자)은 모든 구장에서 표시하지 않음 → 3D 외부 경관(Exterior)이 대신함. 파일은 그대로
              const inv = [...(o.invisibleMaterials ?? []), 'skyline_day'];
              model.traverse((c) => {
                const cm = c as THREE.Mesh;
                if (cm.isMesh && (Array.isArray(cm.material) ? cm.material : [cm.material]).every((x) => inv.includes(x.name))) cm.visible = false;
              });
            }
            if (o.fenceAds) {
              const fa = buildFenceAds(model, o.fenceAds, base, o.fenceAds.wallMaterial, 85, 135, true, o.fenceAds.panelY0 ?? 0.9, o.fenceAds.panelH ?? 2.4);
              if (fa) model.add(fa);
              if (o.fenceAds.backstopMaterial) {
                // 포수·심판 뒤: 가운데 전광 띠 + 양옆 흰 글자
                const bs = buildShellBackstop(model, o.fenceAds.backstopMaterial, o.rotYDeg, {
                  wall: o.fenceAds.letters?.wall ?? '#17191d',
                  ink: o.fenceAds.letters?.ink,
                  panels: 4,
                  w: 4,
                  h: 1.4,
                  ...o.fenceAds.backstop,
                });
                if (bs) model.add(bs);
              }
            }
            if (o.dugoutBanner) {
              const db = o.dugoutBanner;
              model.traverse((c) => {
                const m = c as THREE.Mesh;
                if (!m.isMesh || Array.isArray(m.material) || m.material.name !== db.material) return;
                const sm = m.material as THREE.MeshPhongMaterial;
                sm.map = dugoutBannerTexture(shellClubText(db.text));
                sm.color.set(0xffffff);
                sm.needsUpdate = true;
              });
            }
            const root = new THREE.Group();
            root.name = `${o.dir}_OBJ`;
            // OBJ UV 는 아래쪽이 v=0 (캔버스 텍스처 그대로 사용 · GLB 처럼 상하 반전하지 않음)
            root.userData.ledUvBottomUp = true;
            if (o.ledMaterial) {
              model.traverse((c) => {
                const m = c as THREE.Mesh;
                if (m.isMesh && !Array.isArray(m.material) && m.material.name === o.ledMaterial) {
                  m.name = 'LED_Main';
                  // 원본 OBJ 전광판 UV가 [0,1]을 벗어난 경우(예: 문학 빅보드 v∈[0.98,1.98]) [0,1]로 정규화해 화면이 정확히 꽉 차게 표시
                  const uv = m.geometry.getAttribute('uv');
                  if (uv && uv.count > 0) {
                    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
                    for (let i = 0; i < uv.count; i++) {
                      const u = uv.getX(i), v = uv.getY(i);
                      if (u < minU) minU = u; if (u > maxU) maxU = u;
                      if (v < minV) minV = v; if (v > maxV) maxV = v;
                    }
                    if (minU < -0.05 || maxU > 1.05 || minV < -0.05 || maxV > 1.05) {
                      const spanU = Math.max(1e-5, maxU - minU);
                      const spanV = Math.max(1e-5, maxV - minV);
                      for (let i = 0; i < uv.count; i++) {
                        uv.setXY(i, (uv.getX(i) - minU) / spanU, (uv.getY(i) - minV) / spanV);
                      }
                      uv.needsUpdate = true;
                    }
                  }
                }
              });
            }
            root.rotation.y = THREE.MathUtils.degToRad(o.rotYDeg);
            root.add(model);
            if (o.seatSurfaces) {
              const seats = buildSeatRows(model, o.seatSurfaces, THREE.MathUtils.degToRad(o.rotYDeg));
              if (seats) model.add(seats);
              console.info('[live3d] 원본 구장 관중석 좌석 배치', { dir: o.dir, seats: seats?.count ?? 0 });
            }
            // 반드시 좌석 배치 뒤에: 여기서 구장 회전이 행렬에 반영되므로, 먼저 부르면 좌석에 회전이 두 번 들어감
            dropBuriedPlates(root);
            markProps(root);
            dropOuterGround(root, o.dir === 'sajik_original' ? 4.6 : 1.2);
            if (o.fenceAds?.boards) {
              const fa = o.fenceAds;
              const tl = new THREE.TextureLoader();
              const boards = buildStandBoards(fa.boards!, fa.ads.slice(0, 8).map((f) => {
                const tx = tl.load(resolvePublicAssetUrl(fa.dir + encodeURIComponent(f)));
                tx.colorSpace = THREE.SRGBColorSpace;
                tx.anisotropy = 8;
                return tx;
              }));
              boards.rotation.y = -root.rotation.y; // 각도는 중견수 기준
              root.add(boards);
            }
            if (o.domeRoof) {
              const dr = o.domeRoof;
              root.updateMatrixWorld(true);
              let band: THREE.Mesh | null = null;
              model.traverse((c) => {
                const m = c as THREE.Mesh;
                if (!m.isMesh || Array.isArray(m.material)) return;
                if (m.material.name === dr.cladding) band = m;
                if (dr.hide.includes(m.material.name)) m.visible = false;
              });
              if (band) {
                const dome = buildGocheokDome(band);
                (band as THREE.Mesh).visible = false; // 새 외피와 천장 사이에 묻힘
                dome.rotation.y = -root.rotation.y; // 지붕은 홈 기준 좌표로 지음
                root.add(dome);
              }
            }
            {
              // 홈 기준 좌표로 짓고 구장 회전만큼 되돌려 붙임
              root.updateMatrixWorld(true);
              const add = (x: THREE.Object3D | null) => {
                if (!x) return;
                x.rotation.y = -root.rotation.y;
                root.add(x);
              };
              if (o.trimRoof) trimRoof(model, o.trimRoof);
              if (o.lightTowers) add(buildLightTowers(o.lightTowers));
              if (o.deckRibbon) add(buildDeckRibbon(model, o.deckRibbon, o.deckRibbon.text, o.deckRibbon.color));
            }
            const clips = (model as THREE.Object3D & { animations?: THREE.AnimationClip[] }).animations ?? [];
            console.info('[live3d] 원본 구장 모델 로드 성공', {
              path: objUrl,
              mtl: mtlUrl,
              meshes,
              bones,
              animationClips: clips.map((a) => a.name),
            });
            res(root);
          },
          undefined,
          (e) => {
            console.error('[live3d] 원본 구장 모델(OBJ) 로드 실패 — 대체 모델을 만들지 않음', { path: objUrl, error: e });
            rej(e);
          }
        );
      },
      undefined,
      (e) => {
        console.error('[live3d] 원본 구장 재질(MTL) 로드 실패 — 대체 모델을 만들지 않음', { path: mtlUrl, error: e });
        rej(e);
      }
    );
  });
}

/** 더그아웃 지붕 띠 텍스처 (원본과 같은 1000×100 비율): 검정 바탕 · 가운데 흰 글씨 (로고 없음) */
function dugoutBannerTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2000;
  c.height = 200;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0b0b0c';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 120px "Arial Narrow", "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(text, c.width / 2, c.height / 2 + 6, c.width - 520);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 원래 광고 판은 담장에 뚫린 자리를 메우고 있어서, 숨기기만 하면 새 광고 아래로 담장 뒤 흰 바닥이 비친다.
 * 담장 높이에 있는 부분만 담장과 같은 쿠션 재질로 다시 그려 막는다 (원래 광고 그림은 계속 숨김).
 */
function fillWallHoles(model: THREE.Object3D, hidden: THREE.Mesh[], wall: THREE.Mesh, rMin: number, rMax: number): void {
  if (Array.isArray(wall.material)) return;
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  for (const m of hidden) {
    const g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    const P = g.getAttribute('position');
    const ix = g.index;
    const n = ix ? ix.count : P.count;
    const keep: number[] = [];
    for (let t = 0; t < n; t += 3) {
      const tri = [0, 1, 2].map((k) => (ix ? ix.getX(t + k) : t + k));
      if (tri.every((i) => P.getY(i) < 5 && Math.hypot(P.getX(i), P.getZ(i)) > rMin && Math.hypot(P.getX(i), P.getZ(i)) < rMax)) keep.push(...tri);
    }
    if (!keep.length) {
      g.dispose();
      continue;
    }
    g.clearGroups();
    g.setIndex(keep);
    // 새 광고판을 가리지 않게 담장 뒤쪽으로 35cm 물림
    for (const i of new Set(keep)) {
      const k = 1 + 0.35 / Math.hypot(P.getX(i), P.getZ(i));
      P.setXYZ(i, P.getX(i) * k, P.getY(i), P.getZ(i) * k);
    }
    const fill = new THREE.Mesh(g, wall.material);
    fill.name = 'Wall_Filler';
    fill.receiveShadow = true;
    model.add(fill);
  }
}

/**
 * 외야 담장 광고판: 담장 메시(wallMaterial)에 홈에서 0.5°마다 광선을 쏴 담장 안쪽 면을 찾고,
 * 그 곡선을 따라 4.3m 높이 광고 띠(광고 사진 · 로고판 번갈아)를 담장 앞 6cm에 덧댐. 원래 담장 위 광고 판(hideMaterials)은 숨김.
 */
function buildFenceAds(
  model: THREE.Object3D,
  cfg: { hideMaterials: string[]; dir: string; ads: string[]; logoSheet?: string; logoGrid?: [number, number]; letters?: FenceLetters },
  base: string,
  wallMaterial: string,
  rMin: number,
  rMax: number,
  withLogos: boolean,
  /** 광고판 아래 끝 높이·판 높이(m) — 사람 키(1.8m) 기준 실제 크기 */
  panelY0: number,
  panelH: number
): THREE.Group | null {
  model.updateMatrixWorld(true);
  const walls: THREE.Mesh[] = [];
  const hidden: THREE.Mesh[] = [];
  model.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    const names = (Array.isArray(m.material) ? m.material : [m.material]).map((x) => x.name);
    if (names.includes(wallMaterial)) walls.push(m);
    if (names.some((n) => cfg.hideMaterials.includes(n))) {
      m.visible = false;
      hidden.push(m);
    }
  });
  if (!walls.length) return null;
  if (withLogos) fillWallHoles(model, hidden, walls[0], rMin, rMax);
  const sides = walls.map((w) => (w.material as THREE.Material).side);
  walls.forEach((w) => ((w.material as THREE.Material).side = THREE.DoubleSide));
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const ray = new THREE.Raycaster();
  ray.far = 160;
  const pts: { a: number; p: THREE.Vector3; top: number }[] = [];
  const worldOrigin = new THREE.Vector3(0, 0.8, 0).applyMatrix4(model.matrixWorld);
  for (let deg = 0; deg < 360; deg += 0.5) {
    const a = (deg * Math.PI) / 180;
    const dirL = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const dirW = dirL.clone().transformDirection(model.matrixWorld);
    ray.set(worldOrigin, dirW);
    // 담장 거리(rMin~rMax)의 첫 면 (다른 거리의 벽은 건너뜀)
    const hit = ray.intersectObjects(walls, false).find((h) => {
      const q = h.point.clone().applyMatrix4(inv);
      const rr = Math.hypot(q.x, q.z);
      return rr >= rMin && rr <= rMax;
    });
    if (!hit) continue;
    const p = hit.point.clone().applyMatrix4(inv);
    // 담장 윗면 높이: 담장 바로 뒤 위에서 아래로 광선 (구간마다 담장 높이가 다름)
    const out = new THREE.Vector3(p.x, 0, p.z).normalize();
    const above = new THREE.Vector3(p.x + out.x * 0.25, 12, p.z + out.z * 0.25).applyMatrix4(model.matrixWorld);
    ray.set(above, new THREE.Vector3(0, -1, 0));
    const th = ray.intersectObjects(walls, false)[0];
    const top = th ? th.point.clone().applyMatrix4(inv).y : 4.3;
    pts.push({ a: deg, p: new THREE.Vector3(p.x, 0, p.z), top: Math.min(5, Math.max(2, top)) });
  }
  walls.forEach((w, i) => ((w.material as THREE.Material).side = sides[i]));
  if (pts.length < 20) return null;
  // 가장 긴 연속 구간 (0°/360° 경계 넘김 처리)
  const runs: (typeof pts)[] = [];
  for (const q of pts) {
    const last = runs[runs.length - 1];
    if (last && q.a - last[last.length - 1].a <= 4.01) last.push(q); // 메시 이음매로 광선이 빠지는 작은 틈은 이어 붙임
    else runs.push([q]);
  }
  if (runs.length > 1 && runs[0][0].a <= 4 && runs[runs.length - 1][runs[runs.length - 1].length - 1].a >= 356) {
    runs[0] = [...runs.pop()!, ...runs[0]];
  }
  const run = runs.sort((x, y) => y.length - x.length)[0];
  // 홈 쪽으로 6cm 당긴 곡선 + 누적 길이
  const curve = run.map((q) => q.p.clone().addScaledVector(q.p.clone().normalize(), -0.06));
  const tops = run.map((q) => q.top);
  const acc = [0];
  for (let i = 1; i < curve.length; i++) acc.push(acc[i - 1] + curve[i].distanceTo(curve[i - 1]));
  const total = acc[acc.length - 1];
  if (withLogos && cfg.letters) {
    // 실제 구장처럼 짙은 담장 위 흰 글자 광고 · 그라운드에서 봤을 때 왼쪽부터 읽히는 방향으로 놓음
    const a = curve[0];
    const b = curve[curve.length - 1];
    const flip = a.x * b.z - a.z * b.x < 0;
    const near = (d: number) => (s: number) => {
      const q = flip ? total - s : s;
      let i = 1;
      while (i < acc.length - 1 && acc[i] < q) i++;
      const k = Math.min(1, Math.max(0, (q - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1])));
      const p = curve[i - 1].clone().lerp(curve[i], k);
      const r = 1 - d / Math.hypot(p.x, p.z);
      return { x: p.x * r, z: p.z * r, top: tops[i - 1] + (tops[i] - tops[i - 1]) * k };
    };
    const g = new THREE.Group();
    g.name = 'Fence_Ads';
    g.add(buildFenceSkin(near(0), total, cfg.letters.wall), buildFenceLetters(near(0.04), total, cfg.letters));
    return g;
  }
  const W = panelH * 4; // 광고 사진 · 로고 칸 모두 가로:세로 4:1

  const loader = new THREE.TextureLoader();
  const load = (f: string) => {
    const url = cfg.dir.startsWith('/')
      ? resolvePublicAssetUrl(cfg.dir + encodeURIComponent(f))
      : base + cfg.dir + encodeURIComponent(f);
    const tx = loader.load(url);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = 8;
    return tx;
  };
  const adTex = cfg.ads.map(load);
  // 스폰서 로고 시트는 선택 (가상 리그: 광고 사진만 이어 붙임)
  const logoTex: THREE.Texture[] = [];
  const sheet = cfg.logoSheet ? load(cfg.logoSheet) : null;
  const [cols, rows] = sheet && cfg.logoGrid ? cfg.logoGrid : [0, 0];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const tx = sheet!.clone();
      tx.repeat.set(1 / cols, 1 / rows);
      tx.offset.set(c / cols, 1 - (r + 1) / rows);
      logoTex.push(tx);
    }
  // 순서: 광고 1 → 로고 2 → 광고 1 → 로고 2 …
  const seq: { tex: THREE.Texture; logo: boolean }[] = [];
  let ai = 0;
  let li = 0;
  while (seq.length * W < total + W) {
    seq.push({ tex: adTex[ai++ % adTex.length], logo: false });
    if (!withLogos || !logoTex.length) continue;
    seq.push({ tex: logoTex[li++ % logoTex.length], logo: true });
    seq.push({ tex: logoTex[li++ % logoTex.length], logo: true });
  }
  const group = new THREE.Group();
  group.name = 'Fence_Ads';
  const pointAt = (s: number) => {
    let i = 1;
    while (i < acc.length - 1 && acc[i] < s) i++;
    const k = Math.min(1, Math.max(0, (s - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1])));
    return { p: curve[i - 1].clone().lerp(curve[i], k), top: tops[i - 1] + (tops[i] - tops[i - 1]) * k };
  };
  const start = (total - Math.floor(total / W) * W) / 2 - W; // 가운데 맞춤 (양 끝은 잘린 칸)
  seq.forEach((sg, n) => {
    const s0 = Math.max(0, start + n * W);
    const s1 = Math.min(total, start + (n + 1) * W);
    if (s1 - s0 < 0.3) return;
    const steps = Math.max(2, Math.ceil((s1 - s0) / 1.5));
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= steps; j++) {
      const s = s0 + ((s1 - s0) * j) / steps;
      const { p, top } = pointAt(s);
      const u = (s - (start + n * W)) / W;
      const y1 = Math.min(top - 0.1, panelY0 + panelH);
      pos.push(p.x, y1 - panelH, p.z, p.x, y1, p.z);
      uv.push(u, 0, u, 1);
      if (j) {
        const b = (j - 1) * 2;
        idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, applySurface(new THREE.MeshStandardMaterial({ map: sg.tex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 'print'));
    mesh.name = sg.logo ? 'Fence_Logo' : 'Fence_Ad';
    group.add(mesh);
  });
  return group;
}

/** 빛나는 점 스프라이트 텍스처 (가산 혼합용) */
let glowTex: THREE.Texture | null = null;
function glowTexture(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.2, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

/**
 * 전광판 위 장식 (사직 전광판 사진 기준 · 모델 형상은 그대로, 장식만 추가):
 *  은색 구단명 간판 · 그 위 T 방패 엠블럼 · 전광판 바로 위 시계(현재 시각) · 철탑 꼭대기 빨간 항공등(천천히 깜박임)
 * 위치는 원본 모델에서 측정: 전광판 화면 메시의 윗변·가로 방향, 전광판 위 철탑 꼭짓점(봉우리)
 */
function buildScoreboardCrown(model: THREE.Object3D, led: THREE.Mesh, text: string, emblemUrl: string): THREE.Group {
  model.updateMatrixWorld(true);
  const group = new THREE.Group();
  group.name = 'Scoreboard_Crown';
  const P = led.geometry.getAttribute('position');
  const vs: THREE.Vector3[] = [];
  for (let i = 0; i < P.count; i++) vs.push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(led.matrixWorld));
  const top = Math.max(...vs.map((v) => v.y));
  const c = vs.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(vs.length);
  const fwd = new THREE.Vector3(-c.x, 0, -c.z).normalize(); // 홈 쪽
  const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
  const us = vs.map((v) => v.clone().sub(c).dot(side));
  const W = Math.max(...us) - Math.min(...us);
  // 철탑 봉우리: 전광판 위·앞뒤 8m 안 꼭짓점을 가로 1.5m 칸으로 나눠 칸별 최고점 → 이웃보다 높은 칸
  const bins = new Map<number, { y: number; w: number }>();
  const v = new THREE.Vector3();
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m === led || o.name === 'Seats_Rows') return;
    const Q = m.geometry.getAttribute('position');
    for (let i = 0; i < Q.count; i++) {
      v.fromBufferAttribute(Q, i).applyMatrix4(m.matrixWorld);
      if (v.y < top + 1) continue;
      const d = v.clone().sub(c);
      const u = d.dot(side);
      const w = d.x * fwd.x + d.z * fwd.z;
      if (Math.abs(u) > W / 2 + 6 || Math.abs(w) > 8) continue;
      const b = Math.round(u / 1.5);
      const cur = bins.get(b);
      if (!cur || cur.y < v.y) bins.set(b, { y: v.y, w });
    }
  });
  const keys = [...bins.keys()].sort((a, b) => a - b);
  const peaks: { u: number; y: number; w: number }[] = [];
  for (const k of keys) {
    const here = bins.get(k)!;
    let peak = here.y > top + 1.5;
    for (let d = -2; d <= 2 && peak; d++) if (d && (bins.get(k + d)?.y ?? -1) > here.y) peak = false;
    if (peak && !peaks.some((p) => Math.abs(p.u - k * 1.5) < 3)) peaks.push({ u: k * 1.5, y: here.y, w: here.w });
  }
  // 간판 가운데 = 가장 높은 두 봉우리의 가운데 (없으면 전광판 가운데)
  const tall = [...peaks].sort((a, b) => b.y - a.y).slice(0, 2);
  const cu = tall.length === 2 ? (tall[0].u + tall[1].u) / 2 : 0;
  const peakTop = tall.length ? tall[0].y : top + 8;
  const at = (u: number, y: number, w: number) => c.clone().addScaledVector(side, u).addScaledVector(fwd, w).setY(y);
  const face = (obj: THREE.Object3D) => obj.lookAt(obj.position.clone().add(fwd));

  const RED = new THREE.Color('#ff2a1a');
  const glowMat = (color: THREE.Color, opacity: number) =>
    new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });

  // 1) 구단명 간판 (빨간 네온 글씨)
  const tc = document.createElement('canvas');
  tc.width = 1600;
  tc.height = 220;
  const tctx = tc.getContext('2d')!;
  tctx.textAlign = 'center';
  tctx.textBaseline = 'middle';
  // 은색 이탤릭 글씨 · 남색 바깥 테두리 · 빨간 안쪽 테두리 (부산 타이탄즈 전광판 간판)
  tctx.font = 'italic 900 170px "Arial Black", "Helvetica Neue", Arial, sans-serif';
  tctx.lineJoin = 'round';
  tctx.shadowColor = 'rgba(255,255,255,0.55)';
  tctx.shadowBlur = 22;
  tctx.strokeStyle = '#0d1838';
  tctx.lineWidth = 30;
  tctx.strokeText(text, 800, 118, 1540);
  tctx.shadowBlur = 0;
  tctx.strokeStyle = '#d0202c';
  tctx.lineWidth = 14;
  tctx.strokeText(text, 800, 118, 1540);
  const silver = tctx.createLinearGradient(0, 40, 0, 190);
  silver.addColorStop(0, '#ffffff');
  silver.addColorStop(0.55, '#dfe4ee');
  silver.addColorStop(1, '#9aa3b5');
  tctx.fillStyle = silver;
  tctx.fillText(text, 800, 118, 1540);
  const signTex = new THREE.CanvasTexture(tc);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.anisotropy = 4;
  const signW = Math.min(20, W * 0.5);
  const signH = (signW * 220) / 1600;
  const signY = top + (peakTop - top) * 0.42;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(signW, signH),
    new THREE.MeshBasicMaterial({ map: signTex, transparent: true, toneMapped: false, depthWrite: false, side: THREE.DoubleSide })
  );
  sign.position.copy(at(cu, signY, 0.6));
  face(sign);
  group.add(sign);
  const signGlow = new THREE.Sprite(glowMat(new THREE.Color('#9fb6ff'), 0.22));
  signGlow.scale.set(signW * 1.15, signH * 3.2, 1);
  signGlow.position.copy(at(cu, signY, 0.4));
  group.add(signGlow);

  // 2) 구단 엠블럼 (부산 타이탄즈 T 방패)
  const logoTex = new THREE.TextureLoader().load(emblemUrl);
  logoTex.colorSpace = THREE.SRGBColorSpace;
  logoTex.anisotropy = 4;
  const logoS = signH * 1.5;
  const logo = new THREE.Mesh(
    new THREE.PlaneGeometry(logoS, logoS),
    new THREE.MeshBasicMaterial({ map: logoTex, transparent: true, alphaTest: 0.05, toneMapped: false, depthWrite: false, side: THREE.DoubleSide })
  );
  // 글씨를 가리지 않게: 엠블럼 아래 끝을 간판 윗변보다 위에 둠
  const logoY = signY + signH / 2 + signH * 0.1 + logoS / 2;
  logo.position.copy(at(cu, logoY, 0.6));
  face(logo);
  group.add(logo);
  const logoGlow = new THREE.Sprite(glowMat(new THREE.Color('#7f9cff'), 0.25));
  logoGlow.scale.set(logoS * 1.5, logoS * 1.5, 1);
  logoGlow.position.copy(at(cu, logoY, 0.4));
  group.add(logoGlow);

  // 3) 시계 (전광판 바로 위 · 현재 시각, 1분마다 갱신)
  const cc = document.createElement('canvas');
  cc.width = 320;
  cc.height = 120;
  const cctx = cc.getContext('2d')!;
  const clockTex = new THREE.CanvasTexture(cc);
  clockTex.colorSpace = THREE.SRGBColorSpace;
  let shown = '';
  const drawClock = () => {
    const d = new Date();
    const s = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    if (s === shown) return;
    shown = s;
    cctx.fillStyle = '#111111';
    cctx.fillRect(0, 0, 320, 120);
    cctx.fillStyle = '#ffb547';
    cctx.textAlign = 'center';
    cctx.textBaseline = 'middle';
    cctx.font = 'bold 92px "Courier New", monospace';
    cctx.fillText(s, 160, 64);
    clockTex.needsUpdate = true;
  };
  drawClock();
  const clockW = signW * 0.26;
  const clock = new THREE.Mesh(new THREE.PlaneGeometry(clockW, (clockW * 120) / 320), new THREE.MeshBasicMaterial({ map: clockTex, toneMapped: false, side: THREE.DoubleSide }));
  clock.position.copy(at(cu, Math.min(signY - signH / 2 - (clockW * 60) / 320 - 0.3, top + 1.6), 0.6));
  face(clock);
  group.add(clock);

  // 4) 철탑 꼭대기 빨간 항공등 (천천히 깜박임)
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ff3020', toneMapped: false });
  const lampGeo = new THREE.SphereGeometry(0.28, 10, 8);
  const glows: THREE.SpriteMaterial[] = [];
  for (const pk of peaks) {
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.copy(at(pk.u, pk.y + 0.3, pk.w));
    group.add(lamp);
    const gm = glowMat(RED, 0.8);
    glows.push(gm);
    const s = new THREE.Sprite(gm);
    s.scale.set(3.2, 3.2, 1);
    s.position.copy(lamp.position);
    group.add(s);
  }
  // 매 프레임: 항공등 깜박임 · 시계 갱신 (그려질 때만 호출)
  sign.onBeforeRender = () => {
    const t = performance.now() / 1000;
    const k = 0.45 + 0.55 * Math.max(0, Math.sin(t * 2.4));
    for (const g of glows) g.opacity = 0.25 + 0.7 * k;
    drawClock();
  };
  return group;
}

/** 원본 그라운드 재질 → 잔디인지 흙인지 (게임 그라운드와 같은 재질을 입힘) */
const GROUND_MATCH: Record<string, { url: string; tileM: number }> = {
  Baseball_grass: { url: GRASS_TEXTURE_URLS.dark, tileM: 2.4 },
  artificialturf1: { url: GRASS_TEXTURE_URLS.dark, tileM: 2.4 },
  artificialturf3: { url: GRASS_TEXTURE_URLS.dark, tileM: 2.4 },
  Groundcover_Sand_Smooth1: { url: GRASS_TEXTURE_URLS.dirt, tileM: 3 },
};
/**
 * 원본 모델의 베이스·투수판 밑판(이름 없는 재질)은 게임 지면과 같은 높이라 흰 판이 겹쳐 깜박인다.
 * 게임 베이스·투수판이 따로 있으므로 그 자리의 낮은 삼각형만 표시에서 뺀다 (원본 파일·다른 곳의 같은 재질은 그대로).
 */
function dropBuriedPlates(root: THREE.Object3D): void {
  const spots = [FIRST_BASE, SECOND_BASE, THIRD_BASE, [0, 0, -MOUND_DISTANCE_M]];
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material) || m.material.name !== 'Default_Material') return;
    const P = m.geometry.getAttribute('position');
    const ix = m.geometry.index;
    const n = ix ? ix.count : P.count;
    const keep: number[] = [];
    for (let t = 0; t < n; t += 3) {
      const tri = [0, 1, 2].map((k) => (ix ? ix.getX(t + k) : t + k));
      const buried = spots.some(([x, , z]) =>
        tri.every((i) => {
          v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
          return v.y < 0.4 && Math.hypot(v.x - x, v.z - z) < 1.5;
        })
      );
      if (!buried) keep.push(...tri);
    }
    if (keep.length < n) {
      m.geometry = m.geometry.clone();
      m.geometry.setIndex(keep);
    }
  });
}

/** 원본 모델의 바깥 바닥 재질: 주차장·도로·보도블록·잔디·흙 */
const OUTER_GROUND = /^(parkinglot|road\d|asphalt_new|blacktop|floormasonry|polishedconcrete|grass|dirt)/i;
/**
 * 구장 밖에 깔린 원본 바닥 판(검은 주차장, 갈색·베이지 사각형 등)을 표시에서 뺌 → 그 자리는 외부 경관의 광장이 보임.
 * 지면 높이의 평평한 면만 대상이고 원본 파일은 그대로. top = 바닥 판의 가장 높은 곳 (사직은 4.3m 단 위에 있음)
 */
function dropOuterGround(root: THREE.Object3D, top: number): void {
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const n = new THREE.Vector3();
  const far = (v: THREE.Vector3) => Math.hypot(v.x, v.z + 40);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) return;
    const ground = OUTER_GROUND.test(m.material.name);
    const P = m.geometry.getAttribute('position');
    const ix = m.geometry.index;
    const count = ix ? ix.count : P.count;
    const keep: number[] = [];
    for (let t = 0; t < count; t += 3) {
      const tri = [0, 1, 2].map((k) => (ix ? ix.getX(t + k) : t + k));
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(P, tri[k]).applyMatrix4(m.matrixWorld));
      n.crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      const flat = Math.abs(n.y) > 0.98 && Math.max(a.y, b.y, c.y) < top;
      const mid = Math.hypot((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3 + 40);
      // 바닥 재질이 구장 바깥으로 넓게 뻗은 면은 높이·기울기와 상관없이 뺌 (외야석 잔디는 안쪽이라 남음)
      const reach = Math.max(far(a), far(b), far(c));
      const apron = ground && Math.abs(n.y) > 0.7 && reach > 118 && (mid > 84 || reach > 135);
      if (apron) continue;
      if (!flat || !(ground ? mid > 80 : mid > 105 && Math.max(far(a), far(b), far(c)) > 125)) keep.push(...tri);
    }
    if (!keep.length) m.visible = false;
    else if (keep.length < count) {
      m.geometry = m.geometry.clone();
      m.geometry.setIndex(keep);
    }
  });
}

/** 좌석 1개 (앞 = +Z · 원점 = 앉는 면 · 아래로 받침대 0.45m) */
let seatGeo: THREE.BufferGeometry | null = null;
function seatGeometry(): THREE.BufferGeometry {
  if (seatGeo) return seatGeo;
  const pos: number[] = [];
  const nor: number[] = [];
  // faces = 보이는 면만 (순서: +x -x +y -y +z -z · 면마다 정점 6개) → 좌석당 36 → 18 삼각형
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, faces: number[]) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(x, y, z);
    const P = g.getAttribute('position').array as Float32Array;
    const N = g.getAttribute('normal').array as Float32Array;
    for (const f of faces) {
      pos.push(...P.slice(f * 18, f * 18 + 18));
      nor.push(...N.slice(f * 18, f * 18 + 18));
    }
    g.dispose();
  };
  box(0.46, 0.06, 0.4, 0, 0, 0.02, [2, 4]); // 앉는 면
  box(0.46, 0.42, 0.06, 0, 0.2, -0.19, [0, 1, 2, 4, 5]); // 등받이
  box(0.08, 0.42, 0.24, 0, -0.24, -0.04, [0, 1]); // 받침대
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.computeBoundingBox();
  seatGeo = g;
  return g;
}

/**
 * 관중석 면 위에 좌석 줄 배치 (원본 형상은 바꾸지 않고 좌석 인스턴스만 추가).
 * 경사면: 내려가는 방향을 바라보게 가로 0.56m · 앞뒤 0.9m 간격 (같은 평면은 같은 격자 → 경계 중복 없음), 15석마다 통로.
 * 평면: 홈플레이트 방향을 바라보게 같은 간격. 색 = 구역 (최종 방향 기준 중견수 = -Z):
 *  2층(높이 15.5m 이상) 내야 = 주황 · 1층 본부석(포수 뒤) = 파랑, 그 양옆 = 빨강 · 나머지 = 초록
 * 관중 그림 면(원본 텍스처 파일 없음)은 회색 콘크리트 바닥으로 표시
 */
function buildSeatRows(
  model: THREE.Object3D,
  surf: { slope: string[]; flat: string[]; palette?: SeatPalette },
  rotY: number
): THREE.InstancedMesh | null {
  model.updateMatrixWorld(true);
  const slope = new Set(surf.slope);
  const flat = new Set(surf.flat);
  const pts: { p: THREE.Vector3; yaw: number; bx: number; bz: number }[] = [];
  const SX = 0.56;
  const SD = 0.9;
  const LIFT = 0.45;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const STEP = THREE.MathUtils.degToRad(8);
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const name = m.material.name;
    const isSlope = slope.has(name);
    if (!isSlope && !flat.has(name)) return;
    const mat = applySurface(m.material as THREE.MeshStandardMaterial, 'concrete');
    mat.map = null;
    mat.color.set(0x9c9d98);
    mat.needsUpdate = true;
    const P = m.geometry.getAttribute('position');
    const idx = m.geometry.index;
    const triCount = (idx ? idx.count : P.count) / 3;
    const vi = (k: number) => (idx ? idx.getX(k) : k);
    for (let t = 0; t < triCount; t++) {
      a.fromBufferAttribute(P, vi(t * 3)).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(P, vi(t * 3 + 1)).applyMatrix4(m.matrixWorld);
      c.fromBufferAttribute(P, vi(t * 3 + 2)).applyMatrix4(m.matrixWorld);
      n.subVectors(b, a).cross(e1.subVectors(c, a));
      const area = n.length() / 2;
      if (area < 1) continue;
      n.normalize();
      if (n.y < 0) n.negate();
      if (n.y < 0.15) continue; // 벽면
      // 앞(좌석이 바라보는 수평 방향): 경사면 = 내려가는 방향 · 평면 = 홈플레이트(원점) 방향 (8도 단위 → 같은 격자)
      const fwd = new THREE.Vector3();
      if (isSlope && n.y < 0.985) fwd.set(n.x, 0, n.z).normalize();
      else {
        const ang = Math.round(Math.atan2(-(a.x + b.x + c.x), -(a.z + b.z + c.z)) / STEP) * STEP;
        fwd.set(Math.sin(ang), 0, Math.cos(ang));
      }
      const side = new THREE.Vector3().crossVectors(up, fwd).normalize();
      const au = a.dot(side);
      const aw = a.x * fwd.x + a.z * fwd.z;
      const bu = b.dot(side);
      const bw = b.x * fwd.x + b.z * fwd.z;
      const cu = c.dot(side);
      const cw = c.x * fwd.x + c.z * fwd.z;
      const det = (bw - cw) * (au - cu) + (cu - bu) * (aw - cw);
      if (Math.abs(det) < 1e-6) continue;
      const u0 = Math.ceil(Math.min(au, bu, cu) / SX);
      const u1 = Math.floor(Math.max(au, bu, cu) / SX);
      const w0 = Math.ceil(Math.min(aw, bw, cw) / SD);
      const w1 = Math.floor(Math.max(aw, bw, cw) / SD);
      const yaw = Math.atan2(fwd.x, fwd.z);
      for (let wi = w0; wi <= w1; wi++) {
        for (let ui = u0; ui <= u1; ui++) {
          if (((ui % 15) + 15) % 15 === 0) continue; // 통로
          const pu = ui * SX;
          const pw = wi * SD;
          const l1 = ((bw - cw) * (pu - cu) + (cu - bu) * (pw - cw)) / det;
          const l2 = ((cw - aw) * (pu - cu) + (au - cu) * (pw - cw)) / det;
          const l3 = 1 - l1 - l2;
          if (l1 < 0.01 || l2 < 0.01 || l3 < 0.01) continue;
          const p = new THREE.Vector3().addScaledVector(a, l1).addScaledVector(b, l2).addScaledVector(c, l3);
          p.y += LIFT;
          // 구역 색은 통로로 나뉜 블록 단위 (블록 가운데 열의 수평 위치로 판정 → 경계가 통로와 일치)
          const uc = (Math.floor(ui / 15) * 15 + 7.5) * SX;
          pts.push({ p, yaw, bx: side.x * uc + fwd.x * pw, bz: side.z * uc + fwd.z * pw });
        }
      }
    }
  });
  if (!pts.length) return null;
  const inst = new THREE.InstancedMesh(seatGeometry(), applySurface(new THREE.MeshStandardMaterial({ color: 0xffffff }), 'plastic'), pts.length);
  inst.name = 'Seats_Rows';
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3(1, 1, 1);
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  const GREEN = new THREE.Color(surf.palette?.main ?? '#4f8f2c');
  const ORANGE = new THREE.Color(surf.palette?.upper ?? '#c9742a');
  const BLUE = new THREE.Color(surf.palette?.behindHome ?? '#2e5ea6');
  const RED = new THREE.Color(surf.palette?.infieldSide ?? '#a8392b');
  const OUTFIELD = surf.palette?.outfield ? new THREE.Color(surf.palette.outfield) : null;
  const BANDS = surf.palette?.bands?.map(([d, h]): [number, THREE.Color] => [d, new THREE.Color(h)]);
  const upY = surf.palette?.upperY ?? 15.5;
  const upDeg = surf.palette?.upperDeg ?? 95;
  const cr = Math.cos(rotY);
  const sr = Math.sin(rotY);
  pts.forEach(({ p, yaw, bx, bz }, i) => {
    q.setFromAxisAngle(up, yaw);
    m4.compose(p, q, s);
    inst.setMatrixAt(i, m4);
    // 최종 방향(Y축 회전 후) 좌표로 구역 판정: 중견수 = -Z
    const fx = bx * cr + bz * sr;
    const fz = -bx * sr + bz * cr;
    const phi = Math.abs(THREE.MathUtils.radToDeg(Math.atan2(fx, -fz))); // 0 = 중견수, 180 = 포수 뒤
    const r = Math.hypot(fx, fz);
    const band = BANDS?.find(([d]) => phi > d);
    if (p.y > upY && phi > upDeg) col.copy(ORANGE);
    else if (OUTFIELD && phi < 46) col.copy(OUTFIELD);
    else if (phi > 150 && r < 75) col.copy(BLUE);
    else if (band) col.copy(band[1]);
    else if (phi > 128 && r < 75) col.copy(RED);
    else col.copy(GREEN);
    col.multiplyScalar(0.92 + ((i * 7919) % 17) / 200); // 좌석마다 아주 약간 명암
    inst.setColorAt(i, col);
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}

/**
 * 가상 리그 구장 스킨: stadiums/virtual_skin/skins.json 의 { 구장 키: { 재질 이름: 이미지 } } 대로 재질 텍스처만 교체.
 *  이미지는 원본 텍스처와 같은 크기·칸 배치 (scripts/virtual-league/generateStadiumAds.mjs) 라 UV 그대로 맞음.
 */
let skinIndex: Promise<Record<string, Record<string, string>>> | null = null;
async function applyVirtualSkin(root: THREE.Object3D, key: string): Promise<void> {
  skinIndex ??= fetch(
    resolvePublicAssetUrl(`${LIVE3D_ASSET_BASE}/stadiums/virtual_skin/skins.json?v=${VIRTUAL_SKIN_VERSION}`)
  ).then((r) => (r.ok ? r.json() : {}));
  const skin = (await skinIndex)[key];
  if (!skin) return;
  const loader = new THREE.TextureLoader();
  const texCache = new Map<string, Promise<THREE.Texture>>();
  const tex = (rel: string) => {
    let p = texCache.get(rel);
    if (!p) {
      p = loader
        .loadAsync(resolvePublicAssetUrl(`${LIVE3D_ASSET_BASE}/stadiums/${rel}?v=${VIRTUAL_SKIN_VERSION}`))
        .then((tx) => {
        // GLB 텍스처 규칙과 같게 (UV 위쪽 = v0 · sRGB · UV 반복)
        tx.flipY = false;
        tx.colorSpace = THREE.SRGBColorSpace;
        tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
        tx.anisotropy = 8;
        return tx;
      });
      texCache.set(rel, p);
    }
    return p;
  };
  const jobs: Promise<void>[] = [];
  const seen = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) {
      const rel = m && skin[m.name];
      if (!rel || seen.has(m)) continue;
      seen.add(m);
      jobs.push(
        tex(rel).then((tx) => {
          const old = m.map;
          if (old) {
            tx.repeat.copy(old.repeat);
            tx.offset.copy(old.offset);
          }
          m.map = tx;
          if (m.emissiveMap) m.emissiveMap = tx;
          m.needsUpdate = true;
        })
      );
    }
  });
  await Promise.all(jobs);
}
/** 구장 모델에 붙는 구단 로고 파일 → 구단 */
const LOGO_FILE_TEAM: Record<string, TeamId> = {
  '/logos/hd/LG.png': 'LG',
  '/logos/hd/OB.png': '두산',
  '/logos/hd/SK.png': 'SSG',
  '/logos/hd/WO.png': '키움',
  '/logos/hd/HH.png': '한화',
  '/logos/hd/NC.png': 'NC',
  '/logos/hd/LT.png': '롯데',
  '/logos/hd/HT.png': 'KIA',
  '/logos/hd/KT.png': 'KT',
  '/logos/hd/SS.png': '삼성',
};

/** 에디터·로스터 패치로 바꾼 구단 로고 (없으면 undefined) */
function customShellLogo(url: string): string | undefined {
  const tid = LOGO_FILE_TEAM[url];
  return tid ? getCustomTeamLogo(tid) : undefined;
}

/** 바꾼 로고·구단명이 달라지면 구장 모델을 새로 만들도록 캐시 키에 붙임 */
function shellIdentityKey(o: NonNullable<ShellConfig['originalObj']>): string {
  const logos = Object.values(o.textureOverrides ?? {}).map((u) => customShellLogo(u) ?? '');
  return [...logos, o.scoreboardCrown ? shellClubText(o.scoreboardCrown.text) : ''].join('|');
}

/** 전광판 간판·더그아웃 띠 글자: 롯데 구장만 구단명이 들어가며, 구단명을 바꾸면 바꾼 이름 사용 */
function shellClubText(text: string): string {
  return isTeamNameCustomized('롯데') ? KBO_TEAMS['롯데'].name : text;
}

/** 사용자 로고를 비율 유지한 정사각형으로 그려 재질에 입힘 (불러오지 못하면 기본 로고 유지) */
function applyCustomShellLogo(mat: THREE.MeshPhongMaterial, url: string): void {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const w = img.naturalWidth || 512;
    const h = img.naturalHeight || 512;
    const k = Math.min(512 / w, 512 / h);
    c.getContext('2d')!.drawImage(img, (512 - w * k) / 2, (512 - h * k) / 2, w * k, h * k);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    mat.map = tex;
    mat.needsUpdate = true;
  };
  img.src = resolvePublicAssetUrl(url);
}

const VIRTUAL_SKIN_VERSION = 1;
const cache = new Map<string, Promise<THREE.Group>>();
/** 코드로 짓는 구장 (구단명·로고가 바뀌면 새로 지음) */
function buildCodedShell(ck: string, lod: number): Promise<THREE.Group> {
  const logo = customShellLogo('/logos/hd/HH.png') ?? '/logos/hd/HH.png';
  const clubName = KBO_TEAMS['한화'].name;
  const key = `${ck}|${clubName}|${logo}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const loader = new THREE.TextureLoader();
  const load = (url: string) => {
    const t = loader.load(resolvePublicAssetUrl(url));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const p = Promise.resolve().then(() =>
    buildDaejeonPark({
      dims: HANWHA_BALLPARK_DIMENSIONS,
      lod: Math.max(0, Math.min(2, lod)),
      seat: seatGeometry(),
      ads: SHELLS.hanbat.originalObj!.fenceAds!.ads.map((f) => load(SHELLS.hanbat.originalObj!.fenceAds!.dir + f)),
      clubName,
      clubLogo: load(logo),
    })
  );
  p.catch(() => cache.delete(key));
  cache.set(key, p);
  return p;
}
function loadShell(key: string, lod = 0): Promise<THREE.Group> {
  const cfg = SHELLS[key];
  const file = cfg.native ? cfg.native.lodFiles[Math.max(0, Math.min(2, lod))] : cfg.file;
  const ck = `${key}@${file}${cfg.originalObj ? `@${shellIdentityKey(cfg.originalObj)}` : ''}`;
  const hit = cache.get(ck);
  if (hit) return hit;
  if (cfg.builder) return buildCodedShell(ck, lod);
  if (cfg.originalObj) {
    const p = loadOriginalObj(cfg.originalObj);
    p.catch(() => cache.delete(ck));
    cache.set(ck, p);
    return p;
  }
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const p = new Promise<THREE.Group>((res, rej) =>
    // 자체 제작 구장은 모델이 갱신될 때 브라우저 캐시를 무효화하도록 버전 쿼리 부착
    loader.load(resolvePublicAssetUrl(`${LIVE3D_ASSET_BASE}/stadiums/${file}.glb${cfg.native ? `?v=${NATIVE_SHELL_VERSION}` : ''}`), (g) => res(g.scene), undefined, rej)
  ).then(async (scene) => {
    // 홈팀 테마: 모델마다 별도 인스턴스(캐시 키 = 구장 키)라 한 번만 적용. 실패해도 기본(LG) 테마로 표시
    if (cfg.theme) await applyStadiumTheme(scene, cfg.theme).catch((e) => console.warn('[live3d] 구장 테마 적용 실패 — 기본 테마 사용', e));
    // 가상 리그: 모델에 구워진 실제 광고·구단 로고 재질을 가상 광고·가상 구단 이미지로 교체 (GLB 원본은 그대로)
    await applyVirtualSkin(scene, key).catch((e) => console.warn('[live3d] 가상 광고 스킨 적용 실패', e));
    return scene;
  });
  p.catch(() => cache.delete(ck));
  cache.set(ck, p);
  return p;
}

export interface ShellResult {
  object: THREE.Object3D;
  /** 관중 자리: x, y, z 반복 */
  seats: Float32Array;
  dispose: () => void;
  /** 실제 크기 모델 (절차 담장·전광판·더그아웃 대신 모델 것을 사용) */
  native?: boolean;
  /** 전광판 화면 메시 (경기 전광판 텍스처를 입힘) */
  led?: THREE.Mesh | null;
  /** 전광판과 같은 화면을 보여 주는 보조 화면 (Side_Screen_*) */
  sideScreens?: THREE.Mesh[];
  /** 전광판 UV 가 아래쪽 v=0 (OBJ) — 캔버스 텍스처를 상하 반전하지 않음 */
  ledUvBottomUp?: boolean;
  /** 관중 빌보드 구역 (관중 수에 따라 표시) */
  crowdSections?: THREE.Object3D[];
  /** 좌석 위치가 바닥(단 윗면)이면 앉은 엉덩이 높이만큼 올림 (의자 인스턴스 위치 = 좌석 면이면 0) */
  seatLift?: number;
  /** 외벽 조명 재질 (Facade_Light* — 점수 상황에 따라 색 변경) */
  facadeLights?: THREE.MeshStandardMaterial[];
  /** 점검용: 배율·방위각별 모델 담장 반경 */
  debug?: { scale: number; y0: number; bm: number[] };
}

const BIN_DEG = 2;
const GAP_M = 0.8; // 절차 담장과 모델 벽 사이 간격 (겹침 방지)

function buildShell(src: THREE.Group, cfg: ShellConfig, dims: FieldDimensions): ShellResult {
  src.updateMatrixWorld(true);
  const geos: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
  src.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    // 양자화된 정점 → float 월드 좌표
    const g = new THREE.BufferGeometry();
    const pos = m.geometry.getAttribute('position');
    const p = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      p[i * 3] = v.x;
      p[i * 3 + 1] = v.y;
      p[i * 3 + 2] = v.z;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const uv = m.geometry.getAttribute('uv');
    if (uv) {
      const u = new Float32Array(uv.count * 2);
      for (let i = 0; i < uv.count; i++) {
        u[i * 2] = uv.getX(i);
        u[i * 2 + 1] = uv.getY(i);
      }
      g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
    }
    if (m.geometry.index) g.setIndex(Array.from(m.geometry.index.array as ArrayLike<number>));
    geos.push({ geo: g, mat: m.material as THREE.Material });
  });

  // 1) 모델 좌표 → 홈 기준 극좌표 (phi: 0 = 중견수, + = 1루 쪽)
  const rot = (cfg.rotDeg * Math.PI) / 180;
  const [px, pz] = cfg.plate;
  const toLocal = (x: number, z: number): [number, number] => {
    const dx = x - px;
    const dz = z - pz;
    // 모델 중견수 방향을 -Z 로 되돌림
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    return [dx * c - dz * s, dx * s + dz * c];
  };
  // 그라운드 높이 = 홈 주변 정점 높이 중앙값
  const near: number[] = [];
  for (const { geo } of geos) {
    const a = geo.getAttribute('position').array as Float32Array;
    for (let i = 0; i < a.length; i += 3) {
      const [x, z] = toLocal(a[i], a[i + 2]);
      if (x * x + z * z < 0.06 * 0.06) near.push(a[i + 1]);
    }
  }
  near.sort((a, b) => a - b);
  // 그라운드 높이: 홈 위에서 아래로 쏜 광선이 처음 닿는 면 (모델 바닥면·지붕 영향 없음) — 실패 시 중앙값
  let y0 = near.length ? near[Math.floor(near.length / 2)] : 0;
  {
    const rayY = cfg.rayY ?? 5;
    const rc = new THREE.Raycaster(new THREE.Vector3(px, rayY, pz), new THREE.Vector3(0, -1, 0));
    const hits: number[] = [];
    for (const { geo } of geos) {
      const tmp = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      // 홈~2루 사이 내야 여러 점 (홈 주변 흙이 낮게 파인 모델 대비)
      for (const d of [0.04, 0.08, 0.12, 0.16, 0.2, 0.24]) {
        for (const side of [-0.03, 0.03]) {
          const lx = side;
          const lz = -d;
          // 모델 회전 반영 (toLocal 의 역변환)
          const c = Math.cos(rot);
          const s = Math.sin(rot);
          rc.ray.origin.set(px + lx * c + lz * s, rayY, pz - lx * s + lz * c);
          const h = rc.intersectObject(tmp, false)[0];
          if (h) hits.push(h.point.y);
        }
      }
      (tmp.material as THREE.Material).dispose();
    }
    if (hits.length) {
      hits.sort((a, b) => a - b);
      y0 = hits[Math.floor(hits.length / 2)];
    }
  }
  // 기울어진 그라운드: y = y0 + gx·x + gz·z 평면 (기본은 수평)
  let gx = 0;
  let gz = 0;
  let gc = y0;
  if (cfg.groundFit) {
    const rayY = cfg.rayY ?? 5;
    const pts: [number, number, number][] = [];
    const rc = new THREE.Raycaster();
    const tmps = geos.map(({ geo }) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    for (let r = 0.05; r <= 0.9; r += 0.05) {
      for (let ph = -40; ph <= 40; ph += 10) {
        const lx = Math.sin((ph * Math.PI) / 180) * r;
        const lz = -Math.cos((ph * Math.PI) / 180) * r;
        const wx = px + lx * c + lz * s;
        const wz = pz - lx * s + lz * c;
        rc.set(new THREE.Vector3(wx, rayY, wz), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObjects(tmps, false)[0];
        if (h) pts.push([wx, h.point.y, wz]);
      }
    }
    tmps.forEach((m) => (m.material as THREE.Material).dispose());
    // 최소제곱 평면 → 잔차 큰 점(담장·구조물) 제외 후 다시 맞춤
    let use = pts;
    for (let iter = 0; iter < 3 && use.length >= 6; iter++) {
      let sx = 0, sz = 0, sy = 0, sxx = 0, szz = 0, sxz = 0, sxy = 0, szy = 0;
      const n = use.length;
      for (const [x, y, z] of use) {
        sx += x; sz += z; sy += y; sxx += x * x; szz += z * z; sxz += x * z; sxy += x * y; szy += z * y;
      }
      const mx = sx / n, mz = sz / n, my = sy / n;
      const cxx = sxx / n - mx * mx, czz = szz / n - mz * mz, cxz = sxz / n - mx * mz;
      const cxy = sxy / n - mx * my, czy = szy / n - mz * my;
      const det = cxx * czz - cxz * cxz;
      if (Math.abs(det) < 1e-12) break;
      gx = (cxy * czz - czy * cxz) / det;
      gz = (czy * cxx - cxy * cxz) / det;
      gc = my - gx * mx - gz * mz;
      use = pts.filter(([x, y, z]) => Math.abs(y - (gc + gx * x + gz * z)) < 0.006);
    }
    y0 = gc + gx * px + gz * pz;
  }
  const groundY = (x: number, z: number) => (cfg.groundFit ? gc + gx * x + gz * z : y0);

  // 2) 방위각별 모델 담장 반경 Bm — 그라운드보다 확실히 높은 첫 정점까지 거리
  const bins = Math.round(360 / BIN_DEG);
  const bm = new Float32Array(bins).fill(Infinity);
  const H_THR = 0.012;
  const H_MAX = 0.09; // 지붕·구조물 위쪽은 담장 판정에서 제외
  for (const { geo } of geos) {
    const a = geo.getAttribute('position').array as Float32Array;
    for (let i = 0; i < a.length; i += 3) {
      const hh = a[i + 1] - groundY(a[i], a[i + 2]);
      if (hh < H_THR || hh > H_MAX) continue;
      const [x, z] = toLocal(a[i], a[i + 2]);
      const r = Math.hypot(x, z);
      if (r < 0.06) continue;
      const phi = (Math.atan2(x, -z) * 180) / Math.PI;
      const b = ((Math.floor((phi + 180) / BIN_DEG) % bins) + bins) % bins;
      if (r < bm[b]) bm[b] = r;
    }
  }
  // 빈 칸 보간 + 이웃 중앙값으로 잡음 제거
  const filled = Array.from(bm);
  for (let i = 0; i < bins; i++) {
    if (Number.isFinite(filled[i])) continue;
    for (let k = 1; k < bins; k++) {
      const a = filled[(i - k + bins) % bins];
      const b = filled[(i + k) % bins];
      if (Number.isFinite(a) || Number.isFinite(b)) {
        filled[i] = Number.isFinite(a) ? a : b;
        break;
      }
    }
  }
  const smooth = new Float32Array(bins);
  for (let i = 0; i < bins; i++) {
    const w: number[] = [];
    for (let k = -3; k <= 3; k++) w.push(filled[(i + k + bins) % bins]);
    w.sort((a, b) => a - b);
    smooth[i] = w[3];
  }
  const bmAt = (phi: number): number => {
    const f = (phi + 180) / BIN_DEG - 0.5;
    const i0 = Math.floor(f);
    const t = f - i0;
    const a = smooth[((i0 % bins) + bins) % bins];
    const b = smooth[(((i0 + 1) % bins) + bins) % bins];
    return a + (b - a) * t;
  };
  // 배율 (m / 모델 단위) — 중견수 방향 담장 기준
  const scale = boundaryRadius(dims, 0) / Math.max(0.05, bmAt(0));

  // 3) 방사형 변형
  const seats: number[] = [];
  const out = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  let minY = Infinity;
  for (const { geo, mat } of geos) {
    const a = geo.getAttribute('position').array as Float32Array;
    const inside = new Uint8Array(a.length / 3);
    for (let i = 0, vi = 0; i < a.length; i += 3, vi++) {
      const [x, z] = toLocal(a[i], a[i + 2]);
      const r = Math.hypot(x, z);
      const phi = (Math.atan2(x, -z) * 180) / Math.PI;
      const B = bmAt(phi);
      const bt = boundaryRadius(dims, phi);
      // 높이는 수평과 같은 배율 (모델 비율 그대로 — 찌그러짐 방지)
      const gy = groundY(a[i], a[i + 2]);
      const h = (a[i + 1] - gy) * scale;
      let r2: number;
      let y2: number;
      // 그라운드 높이의 정점만 '담장 안'으로 (높은 구조물은 항상 관중석 쪽)
      if (r < B - 0.004 && a[i + 1] - gy > H_MAX) {
        // 그라운드 위 지붕(돔) — 삼각형째 버림
        inside[vi] = 2;
        r2 = r;
        y2 = h;
      } else if (r < B - 0.004 && a[i + 1] - gy < H_THR * 0.5) {
        r2 = (r * bt) / B;
        y2 = -0.6; // 모델 그라운드는 절차 그라운드 아래로
        inside[vi] = 1;
      } else {
        r2 = bt + GAP_M + Math.max(0, r - B) * scale;
        y2 = h;
      }
      const rad = (phi * Math.PI) / 180;
      a[i] = Math.sin(rad) * r2;
      a[i + 1] = y2;
      a[i + 2] = -Math.cos(rad) * r2;
      if (y2 < minY) minY = y2;
    }
    geo.getAttribute('position').needsUpdate = true;
    // 담장 안·밖을 잇는 삼각형(크게 늘어나는 조각)은 버린다
    if (geo.index) {
      const src = geo.index.array as ArrayLike<number>;
      const keep: number[] = [];
      for (let t = 0; t < src.length; t += 3) {
        const a0 = inside[src[t]];
        const a1 = inside[src[t + 1]];
        const a2 = inside[src[t + 2]];
        if (a0 === 2 || a1 === 2 || a2 === 2) continue;
        if (a0 === a1 && a1 === a2) keep.push(src[t], src[t + 1], src[t + 2]);
      }
      geo.setIndex(keep);
    }
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    // 관중 자리: 위를 향한 좌석 면 (담장 뒤 3~75m, 높이 0.6~38m)
    const idx = geo.index;
    if (idx) {
      const ia = idx.array as ArrayLike<number>;
      const A = new THREE.Vector3();
      const Bv = new THREE.Vector3();
      const C = new THREE.Vector3();
      const n = new THREE.Vector3();
      for (let t = 0; t < ia.length; t += 3) {
        const i0 = ia[t];
        const i1 = ia[t + 1];
        const i2 = ia[t + 2];
        if (inside[i0] || inside[i1] || inside[i2]) continue;
        A.fromArray(a, i0 * 3);
        Bv.fromArray(a, i1 * 3);
        C.fromArray(a, i2 * 3);
        n.subVectors(Bv, A).cross(C.clone().sub(A));
        const area = n.length() / 2;
        if (area < 0.05) continue;
        n.normalize();
        if (n.y < 0.72) continue;
        const cy = (A.y + Bv.y + C.y) / 3;
        if (cy < 0.6 || cy > 55) continue;
        const cx = (A.x + Bv.x + C.x) / 3;
        const cz = (A.z + Bv.z + C.z) / 3;
        const phi = (Math.atan2(cx, -cz) * 180) / Math.PI;
        const d = Math.hypot(cx, cz) - boundaryRadius(dims, phi);
        if (d < 3 || d > 75) continue;
        // 면적 비례 (0.7㎡ 당 1자리)
        const k = Math.min(40, Math.round(area / 0.7));
        for (let j = 0; j < k; j++) {
          let u = Math.random();
          let w = Math.random();
          if (u + w > 1) {
            u = 1 - u;
            w = 1 - w;
          }
          seats.push(A.x + (Bv.x - A.x) * u + (C.x - A.x) * w, A.y + (Bv.y - A.y) * u + (C.y - A.y) * w, A.z + (Bv.z - A.z) * u + (C.z - A.z) * w);
        }
      }
    }
    const m2 = (mat as THREE.MeshStandardMaterial).clone();
    m2.side = THREE.DoubleSide;
    if (m2.map) {
      m2.map.colorSpace = THREE.SRGBColorSpace;
      m2.map.anisotropy = 8;
    }
    m2.roughness = 0.85;
    m2.metalness = 0;
    const mesh = new THREE.Mesh(geo, m2);
    mesh.receiveShadow = true;
    out.add(mesh);
    disposables.push(geo, m2);
  }
  // 구장 바깥 지면
  const ground = new THREE.CircleGeometry(900, 48);
  ground.rotateX(-Math.PI / 2);
  ground.translate(0, Math.min(-0.7, minY - 0.4), -40);
  const gmat = new THREE.MeshStandardMaterial({ color: '#4b5444', roughness: 1 });
  out.add(new THREE.Mesh(ground, gmat));
  disposables.push(ground, gmat);
  return {
    object: out,
    seats: new Float32Array(seats),
    seatLift: 0.42,
    dispose: () => disposables.forEach((d) => d.dispose()),
    debug: { scale, y0, bm: [-180, -135, -90, -45, -20, 0, 20, 45, 90, 135].map((p) => +bmAt(p).toFixed(3)) },
  };
}

/**
 * 관중석 의자 경량화: 중계 카메라에서 보이는 면(좌석 윗면·앞턱, 등받이 앞면·윗면)만 남긴 8 삼각형 의자.
 * Blender 의자(좌석 0.44×0.38 · 등받이 뒤쪽 +Z · 높이 0.91m)와 크기가 맞을 때만 교체 (원본 36 삼각형).
 */
const CHAIR_MIN = new THREE.Vector3(-0.22, 0, -0.19);
const CHAIR_SIZE = new THREE.Vector3(0.44, 0.91, 0.415);
const liteChairs = new Map<string, THREE.BufferGeometry>();
/** box = 원본 의자 지오메트리의 로컬 범위 (압축 GLB 는 좌표가 정규화되어 있어 실제 치수 → 로컬 좌표로 변환) */
function liteChairGeometry(box: THREE.Box3): THREE.BufferGeometry {
  const key = [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].map((v) => v.toFixed(4)).join(',');
  const hit = liteChairs.get(key);
  if (hit) return hit;
  const size = box.getSize(new THREE.Vector3());
  const toLocal = (p: [number, number, number]): [number, number, number] => [
    box.min.x + ((p[0] - CHAIR_MIN.x) / CHAIR_SIZE.x) * size.x,
    box.min.y + ((p[1] - CHAIR_MIN.y) / CHAIR_SIZE.y) * size.y,
    box.min.z + ((p[2] - CHAIR_MIN.z) / CHAIR_SIZE.z) * size.z,
  ];
  const pos: number[] = [];
  const nor: number[] = [];
  const quad = (pts: [number, number, number][], n: [number, number, number]) => {
    const [a, b, c, d] = pts.map((p) => new THREE.Vector3(...toLocal(p)));
    const cr = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const order = cr.dot(new THREE.Vector3(...n)) >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const v of order) {
      pos.push(v.x, v.y, v.z);
      nor.push(...n);
    }
  };
  const x = 0.22;
  quad([[-x, 0.45, -0.19], [x, 0.45, -0.19], [x, 0.45, 0.19], [-x, 0.45, 0.19]], [0, 1, 0]); // 좌석 윗면
  quad([[-x, 0.39, -0.19], [x, 0.39, -0.19], [x, 0.45, -0.19], [-x, 0.45, -0.19]], [0, 0, -1]); // 좌석 앞턱
  quad([[-x, 0.45, 0.175], [x, 0.45, 0.175], [x, 0.91, 0.175], [-x, 0.91, 0.175]], [0, 0, -1]); // 등받이 앞면
  quad([[-x, 0.91, 0.175], [x, 0.91, 0.175], [x, 0.91, 0.225], [-x, 0.91, 0.225]], [0, 1, 0]); // 등받이 윗면
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0.5), 2));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  liteChairs.set(key, g);
  return g;
}
/** Blender 관중석 의자인지: 축별 비율이 0.44 : 0.91 : 0.415 (균일 배율 압축이어도 비율은 유지) */
function isBlenderChair(g: THREE.BufferGeometry): boolean {
  if (!g.boundingBox) g.computeBoundingBox();
  const s = g.boundingBox!.getSize(new THREE.Vector3());
  if (s.y <= 0) return false;
  const near = (v: number, t: number) => Math.abs(v - t) < 0.02;
  return near(s.x / s.y, CHAIR_SIZE.x / CHAIR_SIZE.y) && near(s.z / s.y, CHAIR_SIZE.z / CHAIR_SIZE.y);
}

/**
 * 실제 크기 모델: 그대로 배치. 모델의 그라운드(Field_*)는 게임 그라운드(같은 잔디·흙 사진)와 겹치므로 숨기고,
 * 관중 빌보드(Crowd_*)는 게임의 3D 관중 모델을 쓰므로 숨긴다. 관중 자리 = 좌석 인스턴스 위치.
 */
/**
 * 좌석 인스턴스를 방위(15도)·높이 구역으로 나눔 — 구역마다 화면 밖이면 그리지 않음 (좌석 3만여 개를 매 프레임 전부 그리지 않게).
 * 위치·색·재질은 그대로. 모델은 캐시에서 재사용하므로 한 번만 나눈다.
 */
export function splitInstancedBySector(inst: THREE.InstancedMesh): THREE.InstancedMesh[] {
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const groups = new Map<string, number[]>();
  for (let i = 0; i < inst.count; i++) {
    inst.getMatrixAt(i, m4);
    p.setFromMatrixPosition(m4).applyMatrix4(inst.matrixWorld);
    const k = `${Math.floor(((Math.atan2(p.x, -p.z) * 180) / Math.PI + 180) / 15) % 24}:${p.y > 12 ? 1 : 0}`;
    const g = groups.get(k);
    if (g) g.push(i);
    else groups.set(k, [i]);
  }
  const col = new THREE.Color();
  return [...groups.values()].map((ids) => {
    const part = new THREE.InstancedMesh(inst.geometry, inst.material, ids.length);
    part.name = inst.name;
    part.position.copy(inst.position);
    part.quaternion.copy(inst.quaternion);
    part.scale.copy(inst.scale);
    part.castShadow = inst.castShadow;
    part.receiveShadow = inst.receiveShadow;
    part.userData = { ...inst.userData, sector: true };
    ids.forEach((id, i) => {
      inst.getMatrixAt(id, m4);
      part.setMatrixAt(i, m4);
      if (inst.instanceColor) {
        inst.getColorAt(id, col);
        part.setColorAt(i, col);
      }
    });
    part.computeBoundingSphere();
    return part;
  });
}

function buildNativeShell(src: THREE.Group): ShellResult {
  src.updateMatrixWorld(true);
  // 좌석 위치는 처음 한 번만 계산 (다시 열어도 같은 관중 배치)
  const cachedSeats = src.userData.seatPositions as Float32Array | undefined;
  const seats: number[] = [];
  const toSplit: THREE.InstancedMesh[] = [];
  let led: THREE.Mesh | null = null;
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const treads: THREE.Mesh[] = [];
  const crowdSections: THREE.Object3D[] = [];
  const facadeLights = new Set<THREE.MeshStandardMaterial>();
  const sideScreens: THREE.Mesh[] = [];
  src.traverse((o) => {
    const name = o.name || '';
    if (/^Side_Screen_[LR]$/.test(name)) sideScreens.push(o as THREE.Mesh);
    if (name.startsWith('Field_')) {
      o.visible = false;
      return;
    }
    if (name.startsWith('Crowd_')) {
      // 관중 빌보드: 알파 잘라내기(정렬 문제 없음), 표시는 관중 수에 따라 (setCrowdOccupancy)
      o.visible = false;
      crowdSections.push(o);
      o.traverse((c) => {
        const cm = c as THREE.Mesh;
        if (!cm.isMesh) return;
        const mat = cm.material as THREE.MeshStandardMaterial;
        mat.transparent = false;
        mat.alphaTest = 0.5;
        mat.depthWrite = true;
        mat.needsUpdate = true;
      });
      return;
    }
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.receiveShadow = true;
    if (/^LED_Main(?:[._]\d+)?$/.test(name) || (name.startsWith('LED_Main') && !/Frame|Trim/.test(name) && !led)) led = mesh;
    if (name.startsWith('Facade_Light')) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && 'emissive' in mat) facadeLights.add(mat);
    }
    if (name.startsWith('Tier_')) treads.push(mesh);
    const inst = o as THREE.InstancedMesh;
    if (inst.isInstancedMesh && isBlenderChair(inst.geometry)) inst.geometry = liteChairGeometry(inst.geometry.boundingBox!.clone());
    if (inst.isInstancedMesh && !cachedSeats) {
      if (inst.count > 600) toSplit.push(inst);
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, m4);
        p.setFromMatrixPosition(m4).applyMatrix4(inst.matrixWorld);
        seats.push(p.x, p.y, p.z);
      }
    }
  });
  // 좌석 인스턴스가 없는 LOD: 좌석 단 윗면에서 자리 추출
  if (toSplit.length) {
    src.userData.seatPositions = new Float32Array(seats);
    for (const inst of toSplit) {
      const parent = inst.parent;
      if (!parent) continue;
      parent.add(...splitInstancedBySector(inst));
      parent.remove(inst);
      inst.dispose();
    }
    src.updateMatrixWorld(true);
  }
  const fromChairs = Boolean(cachedSeats) || seats.length > 0;
  if (!fromChairs) {
    const A = new THREE.Vector3();
    const B = new THREE.Vector3();
    const C = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (const mesh of treads) {
      const pos = mesh.geometry.getAttribute('position');
      const idx = mesh.geometry.index;
      if (!idx) continue;
      for (let t = 0; t < idx.count; t += 3) {
        A.fromBufferAttribute(pos, idx.getX(t)).applyMatrix4(mesh.matrixWorld);
        B.fromBufferAttribute(pos, idx.getX(t + 1)).applyMatrix4(mesh.matrixWorld);
        C.fromBufferAttribute(pos, idx.getX(t + 2)).applyMatrix4(mesh.matrixWorld);
        n.subVectors(B, A).cross(C.clone().sub(A));
        const area = n.length() / 2;
        if (area < 0.2 || n.normalize().y < 0.9) continue;
        const k = Math.min(30, Math.round(area / 0.5));
        for (let j = 0; j < k; j++) {
          let u = Math.random();
          let w = Math.random();
          if (u + w > 1) {
            u = 1 - u;
            w = 1 - w;
          }
          seats.push(A.x + (B.x - A.x) * u + (C.x - A.x) * w, A.y + (B.y - A.y) * u + (C.y - A.y) * w, A.z + (B.z - A.z) * u + (C.z - A.z) * w);
        }
      }
    }
  }
  // 모델은 캐시에 남겨 재사용 (정리하지 않음)
  return { object: src, seats: cachedSeats ?? new Float32Array(seats), seatLift: fromChairs ? 0 : 0.42, dispose: () => {}, native: true, led, sideScreens, ledUvBottomUp: Boolean(src.userData.ledUvBottomUp), crowdSections, facadeLights: [...facadeLights] };
}

/** 외벽 조명 색: 홈팀 리드 = 파랑, 추격 = 빨강, 동점 = 흰빛 (Facade_Light 메시가 있는 구장만) */
export const FACADE_LIGHT_COLORS = { leading: '#1e6bff', trailing: '#ff2a2a', tied: '#d8e6ff' } as const;
export function setFacadeLights(shell: ShellResult | null, homeRuns: number, awayRuns: number) {
  const list = shell?.facadeLights;
  if (!list || !list.length) return;
  const hex = homeRuns > awayRuns ? FACADE_LIGHT_COLORS.leading : homeRuns < awayRuns ? FACADE_LIGHT_COLORS.trailing : FACADE_LIGHT_COLORS.tied;
  for (const m of list) {
    m.emissive.set(hex);
    m.color.set(hex);
  }
}

/** 관중 빌보드 구역 표시: 점유율만큼 구역을 고르게 켬 (구역 이름 기준 고정 순서 → 매 경기 같은 배치) */
export function setCrowdOccupancy(shell: ShellResult | null, occupancy: number) {
  const list = shell?.crowdSections;
  if (!list?.length) return;
  const hash = (s: string) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return ((h >>> 0) % 1000) / 1000;
  };
  // 2026.12: 관중 그림판은 새 인스턴스 관중(Crowd.tsx)으로 교체 → 항상 숨김 (모델 파일·구역 정보는 그대로 둠)
  void hash;
  void occupancy;
  for (const o of list) o.visible = false;
}

/** 구장 모델을 불러와 담장 규격에 맞춘 결과 (점검·미리보기용) */
export async function loadStadiumShell(key: string, dims: FieldDimensions, lod = 0): Promise<ShellResult> {
  const src = await loadShell(key, lod);
  return SHELLS[key].native ? buildNativeShell(src) : buildShell(src, SHELLS[key], dims);
}

/** 구장 모델을 불러와 현재 담장 규격에 맞춘다 (실패 시 null → 절차 관중석 유지). lod: 0 높음 · 1 보통 · 2 낮음 */
export function useStadiumShell(key: string | null, dims: FieldDimensions, lod = 0): ShellResult | null {
  const [src, setSrc] = useState<THREE.Group | null>(null);
  useEffect(() => {
    setSrc(null);
    if (!key || !SHELLS[key]) return;
    let alive = true;
    loadShell(key, lod)
      .then((g) => alive && setSrc(g))
      .catch((e) => console.warn('[live3d] 구장 모델 불러오기 실패 — 절차 관중석 사용', e));
    return () => {
      alive = false;
    };
  }, [key, lod]);
  const result = useMemo(
    () => (src && key ? (SHELLS[key].native ? buildNativeShell(src) : buildShell(src, SHELLS[key], dims)) : null),
    [src, key, dims]
  );
  useEffect(() => () => result?.dispose(), [result]);
  return result;
}

export const StadiumShell: React.FC<{ shell: ShellResult }> = ({ shell }) => <primitive object={shell.object} />;
