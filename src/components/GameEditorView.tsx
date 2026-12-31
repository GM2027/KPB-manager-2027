import { nextEditorPhotoFlag } from '../engine/editorPhoto';
import { MAX_MLB_POSTINGS_PER_SEASON, normalizeMlbPostingLimit } from '../engine/mlbPostingLimit';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Camera,
  CheckCircle2,
  Coins,
  Download,
  Globe2,
  GraduationCap,
  History,
  Image as ImageIcon,
  Link2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { DEFAULT_INVESTMENTS, TEAM_STARTING_CASH_BILLION } from '../data/financesData';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import { createNewCareer } from '../data/newGameTemplate';
import {
  BATTER_EDITOR_HIDDEN_TRAITS,
  PITCHER_EDITOR_HIDDEN_TRAITS,
  ALL_ARM_SLOTS,
  ALL_MILITARY_STATUSES,
  ALL_MORALE_STATES,
  ALL_OVERSEAS_LEAGUES,
  ALL_PITCH_ROLES,
  ALL_ROSTER_TIERS,
  applyClubFinancesEditToCareer,
  applyCoachEditToCareer,
  applyOverseasEditToCareer,
  applyPlayerEditToCareer,
  applyPlayerSeasonStatsEditInCareer,
  applyRetiredNumberEditorActionInCareer,
  applyTeamLogoEditToCareer,
  applyTeamNameEditToCareer,
  ClubFinancesEditorDraft,
  createNewPlayerInCareer,
  diffClubFinancesDraft,
  mergePreGameRetiredNumberAction,
  NewPlayerEditorForm,
  OverseasEditorDraft,
  PlayerEditorDraft,
  playerToEditorDraft,
  RetiredNumberEditorAction,
  restoreAllEditorOriginalsInCareer,
  EDITOR_HISTORY_LIMIT,
  hadEarlierEditorEdit,
  restoreSinglePlayerOriginalInCareer,
  SeasonBatterStatsPatch,
  SeasonPitcherStatsPatch,
  undoLastEditorChangeInCareer,
  validateNewPlayerForm,
  validatePlayerEditorDraft,
} from '../engine/editorEngine';
import { revokeGmDismissalIfProtectedInPlace } from '../engine/franchiseSystems';
import { isMilitaryServing } from '../engine/militaryEngine';
import {
  computeDerivedContactPair,
  computeOotpBaserunningOverall,
  computeOotpDefenseForPosition,
  computeOotpBatterOverall,
  computeOotpPitcherOverall,
  evaluatePitcherRoleFit,
} from '../engine/ootpRatingsEngine';
import {
  ALL_FIELD_POSITIONS,
  ALL_HITTER_LINEUP_POSITIONS,
  formatCompactPlayerPosition,
} from '../engine/positionEngine';
import {
  countPreGameEditorChanges,
  createEmptyPreGameEditorStore,
  loadPreGameEditorStore,
  resetPreGameEditorStore,
  savePreGameEditorStore,
} from '../storage/editorStorage';
import {
  BatterStats,
  CareerSave,
  ClubInvestments,
  EditorFieldDiff,
  MilitaryStatus,
  CoachEditorPatch,
  OverseasPlayerRecord,
  PitcherStats,
  PitchTypeName,
  Player,
  Position,
  PreGameEditorStore,
  RosterTier,
  TeamId,
  TicketPricePolicy,
} from '../types/kbo';
import { PlayerPortrait } from './PlayerPortrait';
import { CoachEditorPanel } from './CoachEditorPanel';
import { EditorClubToolsPanel } from './EditorClubToolsPanel';
import { EditorLeagueToolsPanel } from './EditorLeagueToolsPanel';
import { RetiredCareerEditorPanel } from './RetiredCareerEditorPanel';
import { ExpansionColorEditor } from './ExpansionColorEditor';
import { TeamLogo } from './TeamLogo';
import {
  CustomTeamLogoMap,
  formatEditorImageSummary,
  isValidEditorImageUrl,
  canLoadImageUrl,
  processUploadedImageFile,
  setActiveCustomTeamLogos,
} from '../utils/customTeamLogoRegistry';
import {
  CustomTeamNameMap,
  getDefaultTeamName,
  isTeamNameEditable,
  setActiveCustomTeamNames,
  TEAM_NAME_LIMITS,
} from '../utils/customTeamNameRegistry';
import { getActiveRosterPatch } from '../storage/rosterPatchStorage';
import { extractPatchTeamNameMap } from '../engine/rosterPatchEngine';

interface GameEditorViewProps {
  mode: 'PREGAME' | 'INGAME';
  career?: CareerSave;
  onUpdateCareer?: (next: CareerSave, backup?: CareerSave) => void;
  onNotify?: (msg: string, tone?: 'info' | 'success' | 'error') => void;
  onClose?: () => void;
  onPreGameStoreChanged?: (store: PreGameEditorStore) => void;
}

type EditorSubTab =
  | 'players'
  | 'create'
  | 'logos'
  | 'finances'
  | 'coaches'
  | 'clubTools'
  | 'leagueTools'
  | 'retired'
  | 'rules'
  | 'history';
type ScopeFilter = 'ALL' | '1군' | '2군' | '육성' | '상무' | 'FA' | '해외';

interface PendingConfirmState {
  title: string;
  subtitle: string;
  diffs: EditorFieldDiff[];
  warnings?: string[];
  onConfirm: () => void;
}

const DEFAULT_NEW_PLAYER_FORM: NewPlayerEditorForm = {
  name: '',
  teamId: 'SSG',
  role: '타자',
  position: '1B',
  secondaryPositions: [],
  pitchRole: '중간',
  birthDate: '2003-05-15',
  nationality: '한국',
  category: '국내',
  heightCm: 183,
  weightKg: 86,
  throws: 'R',
  bats: 'R',
  uniformNumber: '',
  ability: 65,
  potential: 78,
  contactProxy: 65,
  powerProxy: 65,
  eyeProxy: 64,
  speedProxy: 62,
  defenseProxy: 64,
  stuffProxy: 68,
  controlProxy: 64,
  movementProxy: 65,
  staminaProxy: 56,
  rosterTier: '2군',
  militaryStatus: '군필',
  annualSalary: 0.5,
  years: 1,
  hiddenTrait: '',
  school: '',
  licensedPhotoUrl: '',
};

const PITCHER_POSITIONS: Position[] = ['SP', 'RP', 'CL'];

export const GameEditorView: React.FC<GameEditorViewProps> = ({
  mode,
  career: inGameCareer,
  onUpdateCareer,
  onNotify,
  onClose,
  onPreGameStoreChanged,
}) => {
  const [preGameStore, setPreGameStore] = useState<PreGameEditorStore>(() =>
    mode === 'PREGAME' ? loadPreGameEditorStore() : loadPreGameEditorStore()
  );

  // Build live workspace career for PREGAME mode (reflects base DB + saved pregame overrides)
  const [preGameWorkspace, setPreGameWorkspace] = useState<CareerSave | null>(() => {
    if (mode !== 'PREGAME') return null;
    const store = loadPreGameEditorStore();
    const base = createNewCareer({
      teamId: 'LG',
      seed: 2027,
      skipPreGameEditor: false,
      preGameEditorStoreOverride: store,
    });
    base.editorHistory = [...store.history];
    return base;
  });

  const activeCareer = mode === 'INGAME' ? inGameCareer! : preGameWorkspace!;

  const [subTab, setSubTab] = useState<EditorSubTab>('players');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('ALL');
  const [teamFilter, setTeamFilter] = useState<TeamId | 'ALL'>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | '타자' | '투수'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [selectedOverseasId, setSelectedOverseasId] = useState<string | null>(null);
  const [playerEditSection, setPlayerEditSection] = useState<'bio' | 'ratings' | 'position' | 'contract' | 'stats'>('bio');
  const [seasonBatterDraft, setSeasonBatterDraft] = useState<SeasonBatterStatsPatch | null>(null);
  const [seasonPitcherDraft, setSeasonPitcherDraft] = useState<SeasonPitcherStatsPatch | null>(null);
  const [ootpEditTab, setOotpEditTab] = useState<'batting' | 'pitching' | 'defense' | 'baserunning' | 'personality'>('batting');

  const [playerDraft, setPlayerDraft] = useState<PlayerEditorDraft | null>(null);
  const editorTeamIds = useMemo(() => getActiveTeamIds(activeCareer), [activeCareer]);
  const [overseasDraft, setOverseasDraft] = useState<OverseasEditorDraft | null>(null);
  const maxEditorBirthYear = Math.max(2015, (activeCareer.season || 2027) - 15);
  const defaultNewBirthDate = `${Math.max(1980, (activeCareer.season || 2027) - 22)}-05-15`;
  const [newPlayerForm, setNewPlayerForm] = useState<NewPlayerEditorForm>(() => ({
    ...DEFAULT_NEW_PLAYER_FORM,
    birthDate: defaultNewBirthDate,
    teamId: activeCareer.playerTeamId,
  }));

  const [financeTargetTeam, setFinanceTargetTeam] = useState<TeamId>(activeCareer.playerTeamId);
  const [financeDraft, setFinanceDraft] = useState<ClubFinancesEditorDraft>(() => ({
    teamId: activeCareer.playerTeamId,
    cashBalanceBillion: activeCareer.finances.cashBalanceBillion ?? TEAM_STARTING_CASH_BILLION[activeCareer.playerTeamId],
    ownerBudgetCapBillion: activeCareer.finances.ownerBudgetCapBillion ?? 151.2,
    ticketPricePolicy: activeCareer.finances.ticketPricePolicy ?? '표준',
    krwUnpaidBillion: activeCareer.finances.krwUnpaidBillion ?? 0,
    usdUnpaid: activeCareer.finances.usdUnpaid ?? 0,
    investments: { ...DEFAULT_INVESTMENTS, ...(activeCareer.finances.investments ?? {}) },
  }));

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmState | null>(null);
  const [localNotice, setLocalNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [playerPhotoUrlInput, setPlayerPhotoUrlInput] = useState('');
  const [newPlayerPhotoUrlInput, setNewPlayerPhotoUrlInput] = useState('');
  const [logoUrlInputs, setLogoUrlInputs] = useState<Partial<Record<TeamId, string>>>({});
  const [teamNameInputs, setTeamNameInputs] = useState<
    Partial<Record<TeamId, { name: string; shortName: string; stadium: string }>>
  >({});
  const [uploadingMediaKey, setUploadingMediaKey] = useState<string | null>(null);

  const notify = (text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setLocalNotice({ type: tone === 'error' ? 'err' : 'ok', text });
    onNotify?.(text, tone);
  };

  // Sync finance draft when team selector changes in PREGAME mode or career finances update
  useEffect(() => {
    if (mode === 'PREGAME') {
      const cash =
        preGameStore.clubCashOverrides[financeTargetTeam] ??
        TEAM_STARTING_CASH_BILLION[financeTargetTeam];
      const cap = preGameStore.clubBudgetCapOverrides[financeTargetTeam] ?? 151.2;
      const fac: ClubInvestments = {
        ...DEFAULT_INVESTMENTS,
        ...(preGameStore.clubFacilityOverrides[financeTargetTeam] ?? {}),
      };
      const ticketPolicy = preGameStore.clubTicketPolicyOverrides?.[financeTargetTeam] ?? '표준';
      const krwUnpaid = preGameStore.clubKrwUnpaidOverrides?.[financeTargetTeam] ?? 0;
      setFinanceDraft({
        teamId: financeTargetTeam,
        cashBalanceBillion: cash,
        ownerBudgetCapBillion: cap,
        ticketPricePolicy: ticketPolicy,
        krwUnpaidBillion: krwUnpaid,
        usdUnpaid: 0,
        investments: fac,
      });
    } else if (inGameCareer) {
      setFinanceTargetTeam(inGameCareer.playerTeamId);
      setFinanceDraft({
        teamId: inGameCareer.playerTeamId,
        cashBalanceBillion:
          inGameCareer.finances.cashBalanceBillion ??
          TEAM_STARTING_CASH_BILLION[inGameCareer.playerTeamId],
        ownerBudgetCapBillion: inGameCareer.finances.ownerBudgetCapBillion ?? 151.2,
        ticketPricePolicy: inGameCareer.finances.ticketPricePolicy ?? '표준',
        krwUnpaidBillion: inGameCareer.finances.krwUnpaidBillion ?? 0,
        usdUnpaid: inGameCareer.finances.usdUnpaid ?? 0,
        investments: { ...DEFAULT_INVESTMENTS, ...(inGameCareer.finances.investments ?? {}) },
      });
    }
  }, [mode, financeTargetTeam, inGameCareer, preGameStore]);

  // Filtered KBO players list
  const filteredKboPlayers = useMemo(() => {
    if (scopeFilter === '해외') return [];
    const q = searchQuery.trim().toLowerCase();
    return Object.values(activeCareer.players)
      .filter((p) => {
        if (teamFilter !== 'ALL' && p.teamId !== teamFilter) return false;
        if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
        if (scopeFilter === 'ALL' && !q && p.rosterTier === '제외후보') return false;
        if (scopeFilter === '1군' && p.rosterTier !== '1군') return false;
        if (scopeFilter === '2군' && p.rosterTier !== '2군') return false;
        if (scopeFilter === '육성' && p.rosterTier !== '육성') return false;
        if (scopeFilter === '상무' && !isMilitaryServing(p.militaryStatus)) return false;
        if (scopeFilter === 'FA' && p.rosterTier !== 'FA' && p.contract.status !== 'FA') return false;
        if (q) {
          const hay = `${p.name} ${KBO_TEAMS[p.teamId].name} ${p.teamId} ${p.position} ${p.uniformNumber ?? ''} ${p.id}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.ability - a.ability || b.potential - a.potential);
  }, [activeCareer.players, scopeFilter, teamFilter, roleFilter, searchQuery]);

  // Filtered Overseas players list
  const filteredOverseasPlayers = useMemo(() => {
    if (scopeFilter !== 'ALL' && scopeFilter !== '해외') return [];
    const q = searchQuery.trim().toLowerCase();
    const list = activeCareer.amateurAndOverseas?.overseasPlayers ?? [];
    return list
      .filter((o) => {
        if (roleFilter !== 'ALL' && o.role !== roleFilter) return false;
        if (teamFilter !== 'ALL' && o.originalKboTeamId !== teamFilter) return false;
        if (q) {
          const hay = `${o.name} ${o.clubName} ${o.league} ${o.position} ${o.originalKboTeamId ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.ability - a.ability);
  }, [activeCareer.amateurAndOverseas, scopeFilter, teamFilter, roleFilter, searchQuery]);

  // Auto-select first player if none selected; clear draft if selected player was deleted/restored away
  useEffect(() => {
    if (selectedPlayerId) {
      if (activeCareer.players[selectedPlayerId]) {
        const curPl = activeCareer.players[selectedPlayerId];
        setPlayerDraft(playerToEditorDraft(curPl));
        if (curPl.role === '타자') {
          const st = curPl.stats as BatterStats;
          setSeasonBatterDraft({
            G: st.G ?? 0,
            PA: st.PA ?? 0,
            AB: st.AB ?? 0,
            H: st.H ?? 0,
            B2: st.B2 ?? 0,
            B3: st.B3 ?? 0,
            HR: st.HR ?? 0,
            RBI: st.RBI ?? 0,
            R: st.R ?? 0,
            SB: st.SB ?? 0,
            BB: st.BB ?? 0,
            SO: st.SO ?? 0,
          });
          setSeasonPitcherDraft(null);
        } else {
          const st = curPl.stats as PitcherStats;
          setSeasonPitcherDraft({
            G: st.G ?? 0,
            GS: st.GS ?? 0,
            W: st.W ?? 0,
            L: st.L ?? 0,
            SV: st.SV ?? 0,
            HLD: st.HLD ?? 0,
            outs: st.outs ?? 0,
            H: st.H ?? 0,
            BB: st.BB ?? 0,
            SO: st.SO ?? 0,
            ER: st.ER ?? 0,
            HR: st.HR ?? 0,
          });
          setSeasonBatterDraft(null);
        }
      } else {
        setSelectedPlayerId(null);
        setPlayerDraft(null);
        setSeasonBatterDraft(null);
        setSeasonPitcherDraft(null);
      }
    } else if (selectedOverseasId) {
      const ov = (activeCareer.amateurAndOverseas?.overseasPlayers ?? []).find(
        (o) => o.permanentId === selectedOverseasId
      );
      if (ov) {
        setOverseasDraft({
          permanentId: ov.permanentId,
          name: ov.name,
          birthDate: ov.birthDate ?? '',
          age: ov.age,
          role: ov.role,
          position: ov.position,
          ability: ov.ability,
          potential: ov.potential,
          league: ov.league,
          clubName: ov.clubName,
          originalKboTeamId: ov.originalKboTeamId ?? '',
          annualSalaryUsdThousands: ov.annualSalaryUsdThousands,
          contractYearsRemaining: ov.contractYearsRemaining,
          militaryStatus: ov.militaryStatus === '복무중' ? '복무 중' : (ov.militaryStatus ?? '미확인'),
          returnRestrictionActive: Boolean(ov.returnRestrictionActive),
          photoUrl: ov.photoUrl ?? '',
        });
      }
    }
  }, [selectedPlayerId, selectedOverseasId, activeCareer]);

  const handleSelectKboPlayer = (p: Player) => {
    setSelectedOverseasId(null);
    setOverseasDraft(null);
    setSelectedPlayerId(p.id);
    setPlayerDraft(playerToEditorDraft(p));
    setPlayerPhotoUrlInput(
      p.licensedPhotoUrl && !/^data:image\//i.test(p.licensedPhotoUrl) ? p.licensedPhotoUrl : ''
    );
    setLocalNotice(null);
  };

  const handleSelectOverseasPlayer = (ov: OverseasPlayerRecord) => {
    setSelectedPlayerId(null);
    setPlayerDraft(null);
    setSelectedOverseasId(ov.permanentId);
    setOverseasDraft({
      permanentId: ov.permanentId,
      name: ov.name,
      birthDate: ov.birthDate ?? '',
      age: ov.age,
      role: ov.role,
      position: ov.position,
      ability: ov.ability,
      potential: ov.potential,
      league: ov.league,
      clubName: ov.clubName,
      originalKboTeamId: ov.originalKboTeamId ?? '',
      annualSalaryUsdThousands: ov.annualSalaryUsdThousands,
      contractYearsRemaining: ov.contractYearsRemaining,
      militaryStatus: ov.militaryStatus === '복무중' ? '복무 중' : (ov.militaryStatus ?? '미확인'),
      returnRestrictionActive: Boolean(ov.returnRestrictionActive),
      photoUrl: ov.photoUrl ?? '',
    });
    setLocalNotice(null);
  };

  /** 적용 중인 로스터 패치(ZIP)의 구단명·로고 = 에디터에서 고치지 않은 구단의 기본값 */
  const activePatchNames = extractPatchTeamNameMap(getActiveRosterPatch());
  const activePatchLogos: CustomTeamLogoMap = getActiveRosterPatch()?.clubLogos ?? {};

  const syncActiveTeamIdentityWithPatch = (
    logos?: CustomTeamLogoMap,
    names?: CustomTeamNameMap
  ) => {
    const activePatch = getActiveRosterPatch();
    if (logos !== undefined) {
      setActiveCustomTeamLogos({
        ...(activePatch?.clubLogos ?? {}),
        ...(logos ?? {}),
      });
    }
    if (names !== undefined) {
      setActiveCustomTeamNames({
        ...extractPatchTeamNameMap(activePatch),
        ...(names ?? {}),
      });
    }
  };

  /** 저장에 실패하면 화면만 바뀌고 새 게임에는 빠지는 일이 없도록 오류를 던진다 */
  const persistPreGameUpdate = (nextWorkspace: CareerSave, nextStore: PreGameEditorStore) => {
    if (!savePreGameEditorStore(nextStore)) {
      throw new Error('브라우저 저장 공간이 부족해 저장하지 못했습니다. 더 작은 이미지를 쓰거나 기존 로고·사진을 줄인 뒤 다시 시도해 주세요.');
    }
    setPreGameStore(nextStore);
    setPreGameWorkspace(nextWorkspace);
    syncActiveTeamIdentityWithPatch(
      nextStore.clubLogoOverrides ?? {},
      nextStore.clubNameOverrides ?? {}
    );
    onPreGameStoreChanged?.(nextStore);
  };

  const tryPersistPreGameUpdate = (nextWorkspace: CareerSave, nextStore: PreGameEditorStore): boolean => {
    try {
      persistPreGameUpdate(nextWorkspace, nextStore);
      return true;
    } catch (err) {
      notify(err instanceof Error ? err.message : '프리게임 저장 오류', 'error');
      return false;
    }
  };

  // 선수 프로필 이미지 파일 업로드 (투명 PNG/WebP 지원 · 자동 리사이즈)
  const handlePlayerPhotoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'edit' | 'create'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const key = target === 'edit' ? 'player-edit' : 'player-create';
    setUploadingMediaKey(key);
    try {
      const dataUrl = await processUploadedImageFile(file, {
        maxWidth: 320,
        maxHeight: 400,
      });
      if (target === 'edit') {
        setPlayerDraft((prev) => (prev ? { ...prev, licensedPhotoUrl: dataUrl } : prev));
        setPlayerPhotoUrlInput('');
        notify('프로필 사진이 미리보기에 반영되었습니다. 상단 "변경 전후 비교 · 저장" 버튼을 눌러 확정하세요.', 'success');
      } else {
        setNewPlayerForm((prev) => ({ ...prev, licensedPhotoUrl: dataUrl }));
        setNewPlayerPhotoUrlInput('');
        notify('신규 선수 프로필 사진이 첨부되었습니다.', 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : '이미지 업로드 오류', 'error');
    } finally {
      setUploadingMediaKey(null);
    }
  };

  // 구단 로고 저장 (INGAME: 현재 세이브 즉시 반영 / PREGAME: 프리게임 오버라이드 저장)
  const handleApplyTeamLogo = (teamId: TeamId, nextLogoUrl: string) => {
    const trimmed = nextLogoUrl.trim();
    if (trimmed && !isValidEditorImageUrl(trimmed)) {
      notify('올바른 이미지 URL(https://, /경로) 또는 업로드 이미지를 입력해 주세요.', 'error');
      return;
    }
    try {
      const { nextCareer, logEntry } = applyTeamLogoEditToCareer(
        activeCareer,
        teamId,
        trimmed,
        mode
      );
      if (mode === 'INGAME') {
        syncActiveTeamIdentityWithPatch(nextCareer.customTeamLogos ?? {}, undefined);
        onUpdateCareer?.(nextCareer, activeCareer);
      } else {
        const nextLogos = { ...(preGameStore.clubLogoOverrides ?? {}) };
        if (trimmed) nextLogos[teamId] = trimmed;
        else delete nextLogos[teamId];
        const nextStore: PreGameEditorStore = {
          ...preGameStore,
          updatedAt: new Date().toISOString(),
          clubLogoOverrides: nextLogos,
          history: [logEntry, ...preGameStore.history].slice(0, EDITOR_HISTORY_LIMIT),
        };
        persistPreGameUpdate(nextCareer, nextStore);
      }
      setLogoUrlInputs((prev) => ({ ...prev, [teamId]: '' }));
      notify(
        trimmed
          ? `${KBO_TEAMS[teamId].name} 구단 로고가 변경되었습니다.`
          : `${KBO_TEAMS[teamId].name} 구단 로고가 ${activePatchLogos[teamId] ? '로스터 패치 로고' : '기본 로고'}로 복원되었습니다.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : '구단 로고 변경 오류', 'error');
    }
  };

  /** 주소로 입력한 로고는 실제로 열리는 이미지인지 먼저 확인 */
  const handleApplyTeamLogoUrl = async (teamId: TeamId, url: string) => {
    const trimmed = url.trim();
    if (isValidEditorImageUrl(trimmed) && !trimmed.startsWith('data:')) {
      setUploadingMediaKey(`logo-${teamId}`);
      const ok = await canLoadImageUrl(trimmed);
      setUploadingMediaKey(null);
      if (!ok) {
        notify('이 주소에서 이미지를 불러오지 못했습니다. 이미지 파일을 직접 가리키는 주소인지 확인하거나 파일로 업로드해 주세요.', 'error');
        return;
      }
    }
    handleApplyTeamLogo(teamId, trimmed);
  };

  // 구단명·약칭·홈구장명 저장 (INGAME: 현재 세이브 즉시 반영 / PREGAME: 프리게임 오버라이드 저장 · 빈칸이면 기본값 복원)
  const handleApplyTeamName = (teamId: TeamId, name: string, shortName: string, stadium?: string) => {
    try {
      const { nextCareer, logEntry } = applyTeamNameEditToCareer(
        activeCareer,
        teamId,
        name,
        shortName,
        mode,
        stadium,
        activePatchNames[teamId]
      );
      const entry = nextCareer.customTeamNames?.[teamId] ?? null;
      if (mode === 'INGAME') {
        syncActiveTeamIdentityWithPatch(undefined, nextCareer.customTeamNames ?? {});
        onUpdateCareer?.(nextCareer, activeCareer);
      } else {
        const nextNames = { ...(preGameStore.clubNameOverrides ?? {}) };
        if (entry) nextNames[teamId] = entry;
        else delete nextNames[teamId];
        const nextStore: PreGameEditorStore = {
          ...preGameStore,
          updatedAt: new Date().toISOString(),
          clubNameOverrides: nextNames,
          history: [logEntry, ...preGameStore.history].slice(0, EDITOR_HISTORY_LIMIT),
        };
        persistPreGameUpdate(nextCareer, nextStore);
      }
      setTeamNameInputs((prev) => {
        const nextInputs = { ...prev };
        delete nextInputs[teamId];
        return nextInputs;
      });
      notify(
        entry
          ? `구단·구장명이 '${entry.name} (${entry.shortName}) · ${entry.stadium ?? KBO_TEAMS[teamId].stadium}'(으)로 변경되었습니다.`
          : `구단·구장명이 기본값 '${KBO_TEAMS[teamId].name} · ${KBO_TEAMS[teamId].stadium}'(으)로 복원되었습니다.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : '구단·구장명 변경 오류', 'error');
    }
  };

  // 구단 로고 파일 업로드
  const handleTeamLogoFileChange = async (
    teamId: TeamId,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingMediaKey(`logo-${teamId}`);
    try {
      const dataUrl = await processUploadedImageFile(file, {
        maxWidth: 256,
        maxHeight: 256,
        preferPng: true,
      });
      handleApplyTeamLogo(teamId, dataUrl);
    } catch (err) {
      notify(err instanceof Error ? err.message : '로고 이미지 업로드 오류', 'error');
    } finally {
      setUploadingMediaKey(null);
    }
  };

  // Validate & open before/after confirm modal for KBO Player edit
  const handleReviewPlayerSave = () => {
    if (!playerDraft) return;
    const orig = activeCareer.players[playerDraft.id];
    if (!orig) return;
    const check = validatePlayerEditorDraft(activeCareer, orig, playerDraft);
    if (!check.valid) {
      notify(check.errors.join(' / '), 'error');
      return;
    }
    if (check.diffs.length === 0) {
      notify('변경된 항목이 없습니다.', 'info');
      return;
    }
    setPendingConfirm({
      title: `${orig.name} 선수 데이터 변경 확인`,
      subtitle:
        mode === 'PREGAME'
          ? '프리게임 에디터 수정 사항으로 저장되며, 이후 새로 시작하는 게임에만 적용됩니다.'
          : '현재 진행 중인 세이브 데이터에만 즉시 반영되며 경기·로스터·계약·병역·FA 보상 시스템에 연동됩니다.',
      diffs: check.diffs,
      warnings: check.warnings,
      onConfirm: () => {
        try {
          const { nextCareer, logEntry } = applyPlayerEditToCareer(activeCareer, playerDraft, mode);
          if (mode === 'INGAME') {
            onUpdateCareer?.(nextCareer, activeCareer);
          } else {
            const updatedPl = nextCareer.players[playerDraft.id];
            const isCustomCreated = preGameStore.createdPlayers.some((c) => c.id === updatedPl.id);
            const nextStore: PreGameEditorStore = {
              ...preGameStore,
              updatedAt: new Date().toISOString(),
              playerPatches: isCustomCreated
                ? preGameStore.playerPatches
                : { ...preGameStore.playerPatches, [updatedPl.id]: updatedPl },
              createdPlayers: isCustomCreated
                ? preGameStore.createdPlayers.map((c) => (c.id === updatedPl.id ? updatedPl : c))
                : preGameStore.createdPlayers,
              history: [{ ...logEntry, hadEarlierEdit: Boolean(preGameStore.playerPatches[updatedPl.id]) }, ...preGameStore.history].slice(0, EDITOR_HISTORY_LIMIT),
            };
            persistPreGameUpdate(nextCareer, nextStore);
          }
          setPendingConfirm(null);
          notify(`${playerDraft.name} 선수 수정이 저장되었습니다 (${check.diffs.length}개 항목).`, 'success');
        } catch (err) {
          setPendingConfirm(null);
          notify(err instanceof Error ? err.message : '선수 저장 오류', 'error');
        }
      },
    });
  };

  // Validate & open confirm modal for Overseas Player edit
  const handleReviewOverseasSave = () => {
    if (!overseasDraft) return;
    try {
      const { nextCareer, logEntry, updatedOverseas } = applyOverseasEditToCareer(
        activeCareer,
        overseasDraft,
        mode
      );
      setPendingConfirm({
        title: `[해외] ${overseasDraft.name} 변경 확인`,
        subtitle:
          mode === 'PREGAME'
            ? '프리게임 에디터 해외 진출 선수 수정 사항으로 저장됩니다.'
            : '현재 세이브의 해외 진출 선수 명단에 즉시 반영됩니다.',
        diffs: logEntry.diffs,
        onConfirm: () => {
          if (mode === 'INGAME') {
            onUpdateCareer?.(nextCareer, activeCareer);
          } else {
            const nextStore: PreGameEditorStore = {
              ...preGameStore,
              updatedAt: new Date().toISOString(),
              overseasPatches: {
                ...preGameStore.overseasPatches,
                [updatedOverseas.permanentId]: updatedOverseas,
              },
              history: [{ ...logEntry, hadEarlierEdit: Boolean(preGameStore.overseasPatches[updatedOverseas.permanentId]) }, ...preGameStore.history].slice(0, EDITOR_HISTORY_LIMIT),
            };
            persistPreGameUpdate(nextCareer, nextStore);
          }
          setPendingConfirm(null);
          notify(`${overseasDraft.name} 해외 선수 정보가 수정되었습니다.`, 'success');
        },
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : '해외 선수 수정 오류', 'error');
    }
  };

  // Validate & open confirm modal for Coach edit
  const handleReviewCoachSave = (coachId: string, patch: CoachEditorPatch) => {
    try {
      const { nextCareer, logEntry } = applyCoachEditToCareer(activeCareer, coachId, patch, mode);
      setPendingConfirm({
        title: `[코치] ${patch.name} 변경 확인`,
        subtitle:
          mode === 'PREGAME'
            ? '프리게임 에디터 코치 수정 사항으로 저장되어 새 게임에 적용됩니다.'
            : '현재 세이브의 코치 능력치에 즉시 반영됩니다.',
        diffs: logEntry.diffs,
        onConfirm: () => {
          if (mode === 'INGAME') {
            onUpdateCareer?.(nextCareer, activeCareer);
          } else {
            const nextStore: PreGameEditorStore = {
              ...preGameStore,
              updatedAt: new Date().toISOString(),
              coachPatches: { ...(preGameStore.coachPatches ?? {}), [coachId]: patch },
              history: [{ ...logEntry, hadEarlierEdit: Boolean(preGameStore.coachPatches?.[coachId]) }, ...preGameStore.history].slice(0, EDITOR_HISTORY_LIMIT),
            };
            persistPreGameUpdate(nextCareer, nextStore);
          }
          setPendingConfirm(null);
          notify(`${patch.name} 코치 정보가 수정되었습니다.`, 'success');
        },
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : '코치 수정 오류', 'error');
    }
  };

  // Pregame Retired Number Edit / Add / Remove
  const handlePreGameRetiredAction = (action: RetiredNumberEditorAction) => {
    try {
      const { nextCareer, logEntry } = applyRetiredNumberEditorActionInCareer(activeCareer, action);
      const nextStore: PreGameEditorStore = {
        ...preGameStore,
        updatedAt: new Date().toISOString(),
        retiredNumberActions: mergePreGameRetiredNumberAction(
          preGameStore.retiredNumberActions ?? [],
          action
        ),
        history: [{ ...logEntry, mode: 'PREGAME' as const }, ...preGameStore.history].slice(0, EDITOR_HISTORY_LIMIT),
      };
      persistPreGameUpdate(nextCareer, nextStore);
      notify(`${logEntry.summary} (새 게임 시작 시 자동 반영)`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '영구결번 수정 오류', 'error');
    }
  };
  // Validate & open confirm modal for New Player creation
  const handleReviewNewPlayer = () => {
    const check = validateNewPlayerForm(activeCareer, newPlayerForm);
    if (!check.valid) {
      notify(check.errors.join(' / '), 'error');
      return;
    }
    setPendingConfirm({
      title: `신규 선수 생성 확인: ${newPlayerForm.name.trim()}`,
      subtitle: `${KBO_TEAMS[newPlayerForm.teamId].name} 선수단에 새 선수를 정식 등록합니다.`,
      diffs: check.diffs,
      onConfirm: () => {
        try {
          const { nextCareer, createdPlayer, logEntry } = createNewPlayerInCareer(
            activeCareer,
            newPlayerForm,
            mode
          );
          if (mode === 'INGAME') {
            onUpdateCareer?.(nextCareer, activeCareer);
          } else {
            const nextStore: PreGameEditorStore = {
              ...preGameStore,
              updatedAt: new Date().toISOString(),
              createdPlayers: [...preGameStore.createdPlayers, createdPlayer],
              history: [logEntry, ...preGameStore.history].slice(0, EDITOR_HISTORY_LIMIT),
            };
            persistPreGameUpdate(nextCareer, nextStore);
          }
          setPendingConfirm(null);
          setNewPlayerForm({
            ...DEFAULT_NEW_PLAYER_FORM,
            birthDate: defaultNewBirthDate,
            teamId: newPlayerForm.teamId,
          });
          setNewPlayerPhotoUrlInput('');
          setSubTab('players');
          handleSelectKboPlayer(createdPlayer);
          notify(`신규 선수 ${createdPlayer.name}(${KBO_TEAMS[createdPlayer.teamId].shortName})이(가) 생성되었습니다.`, 'success');
        } catch (err) {
          setPendingConfirm(null);
          notify(err instanceof Error ? err.message : '선수 생성 오류', 'error');
        }
      },
    });
  };

  // Validate & open confirm modal for Club Finances edit
  const handleReviewFinancesSave = () => {
    const baseCareerForDiff =
      mode === 'PREGAME'
        ? {
            ...activeCareer,
            finances: {
              ...activeCareer.finances,
              cashBalanceBillion:
                preGameStore.clubCashOverrides[financeTargetTeam] ??
                TEAM_STARTING_CASH_BILLION[financeTargetTeam],
              ownerBudgetCapBillion:
                preGameStore.clubBudgetCapOverrides[financeTargetTeam] ?? 151.2,
              ticketPricePolicy:
                preGameStore.clubTicketPolicyOverrides?.[financeTargetTeam] ?? '표준',
              krwUnpaidBillion:
                preGameStore.clubKrwUnpaidOverrides?.[financeTargetTeam] ?? 0,
              investments: {
                ...DEFAULT_INVESTMENTS,
                ...(preGameStore.clubFacilityOverrides[financeTargetTeam] ?? {}),
              },
            },
          }
        : activeCareer;

    const check = diffClubFinancesDraft(baseCareerForDiff, financeDraft);
    if (!check.valid) {
      notify(check.errors.join(' / '), 'error');
      return;
    }
    if (check.diffs.length === 0) {
      notify('변경된 재정·예산 항목이 없습니다.', 'info');
      return;
    }
    setPendingConfirm({
      title: `${KBO_TEAMS[financeDraft.teamId].name} 재정 · 예산 변경 확인`,
      subtitle:
        mode === 'PREGAME'
          ? '새 게임 시작 시 해당 구단을 선택했을 때 적용되는 초기 자금·예산·시설 설정입니다.'
          : '현재 세이브의 구단 보유 현금, 예산 상한, 시설 레벨에 즉시 반영됩니다.',
      diffs: check.diffs,
      onConfirm: () => {
        try {
          if (mode === 'INGAME') {
            const { nextCareer } = applyClubFinancesEditToCareer(activeCareer, financeDraft, mode);
            onUpdateCareer?.(nextCareer, activeCareer);
          } else {
            const { nextCareer, logEntry } = applyClubFinancesEditToCareer(
              baseCareerForDiff,
              financeDraft,
              mode
            );
            const nextStore: PreGameEditorStore = {
              ...preGameStore,
              updatedAt: new Date().toISOString(),
              clubCashOverrides: {
                ...preGameStore.clubCashOverrides,
                [financeDraft.teamId]: financeDraft.cashBalanceBillion,
              },
              clubBudgetCapOverrides: {
                ...preGameStore.clubBudgetCapOverrides,
                [financeDraft.teamId]: financeDraft.ownerBudgetCapBillion,
              },
              clubFacilityOverrides: {
                ...preGameStore.clubFacilityOverrides,
                [financeDraft.teamId]: { ...financeDraft.investments },
              },
              clubTicketPolicyOverrides: {
                ...(preGameStore.clubTicketPolicyOverrides ?? {}),
                [financeDraft.teamId]: financeDraft.ticketPricePolicy,
              },
              clubKrwUnpaidOverrides: {
                ...(preGameStore.clubKrwUnpaidOverrides ?? {}),
                [financeDraft.teamId]: financeDraft.krwUnpaidBillion,
              },
              history: [{ ...logEntry, hadEarlierEdit: preGameStore.clubCashOverrides[financeDraft.teamId] !== undefined }, ...preGameStore.history].slice(0, EDITOR_HISTORY_LIMIT),
            };
            persistPreGameUpdate(nextCareer, nextStore);
          }
          setPendingConfirm(null);
          notify(`${KBO_TEAMS[financeDraft.teamId].shortName} 재정·예산 수정이 저장되었습니다.`, 'success');
        } catch (err) {
          setPendingConfirm(null);
          notify(err instanceof Error ? err.message : '재정 저장 오류', 'error');
        }
      },
    });
  };

  // Undo last change
  const handleUndoLast = () => {
    try {
      if (mode === 'INGAME') {
        const { nextCareer, undoneEntry } = undoLastEditorChangeInCareer(activeCareer);
        syncActiveTeamIdentityWithPatch(
          nextCareer.customTeamLogos ?? {},
          nextCareer.customTeamNames ?? {}
        );
        onUpdateCareer?.(nextCareer, activeCareer);
        notify(`직전 변경 취소 완료: ${undoneEntry.summary}`, 'info');
      } else {
        if (preGameStore.history.length === 0) {
          notify('취소할 프리게임 수정 내역이 없습니다.', 'info');
          return;
        }
        const latest = preGameStore.history[0];
        const nextStore: PreGameEditorStore = {
          ...preGameStore,
          updatedAt: new Date().toISOString(),
          history: preGameStore.history.slice(1),
          playerPatches: { ...preGameStore.playerPatches },
          createdPlayers: [...preGameStore.createdPlayers],
          overseasPatches: { ...preGameStore.overseasPatches },
          clubCashOverrides: { ...preGameStore.clubCashOverrides },
          clubBudgetCapOverrides: { ...preGameStore.clubBudgetCapOverrides },
          clubFacilityOverrides: { ...preGameStore.clubFacilityOverrides },
          clubTicketPolicyOverrides: { ...(preGameStore.clubTicketPolicyOverrides ?? {}) },
          clubKrwUnpaidOverrides: { ...(preGameStore.clubKrwUnpaidOverrides ?? {}) },
          clubLogoOverrides: { ...(preGameStore.clubLogoOverrides ?? {}) },
          clubNameOverrides: { ...(preGameStore.clubNameOverrides ?? {}) },
          coachPatches: { ...(preGameStore.coachPatches ?? {}) },
        };
        if (latest.targetType === 'NEW_PLAYER') {
          nextStore.createdPlayers = nextStore.createdPlayers.filter((p) => p.id !== latest.targetId);
        } else if (latest.targetType === 'PLAYER') {
          const createdIdx = nextStore.createdPlayers.findIndex((p) => p.id === latest.targetId);
          if (createdIdx >= 0 && latest.prevSnapshot) {
            // 프리게임에서 직접 생성한 선수의 수정 취소는 createdPlayers 항목을 직전 스냅샷으로 복원
            nextStore.createdPlayers[createdIdx] = latest.prevSnapshot as Player;
            delete nextStore.playerPatches[latest.targetId];
          } else if (latest.prevSnapshot) {
            const hasEarlier = hadEarlierEditorEdit(latest, nextStore.history);
            if (hasEarlier) nextStore.playerPatches[latest.targetId] = latest.prevSnapshot as Player;
            else delete nextStore.playerPatches[latest.targetId];
          } else {
            delete nextStore.playerPatches[latest.targetId];
          }
        } else if (latest.targetType === 'OVERSEAS') {
          const hasEarlier = hadEarlierEditorEdit(latest, nextStore.history);
          if (hasEarlier && latest.prevSnapshot) {
            nextStore.overseasPatches[latest.targetId] = latest.prevSnapshot as OverseasPlayerRecord;
          } else {
            delete nextStore.overseasPatches[latest.targetId];
          }
        } else if (latest.targetType === 'FINANCES') {
          const tid = latest.targetId as TeamId;
          const hasEarlier = hadEarlierEditorEdit(latest, nextStore.history);
          const prevFin = latest.prevSnapshot as
            | {
                cashBalanceBillion?: number | null;
                ownerBudgetCapBillion?: number;
                ticketPricePolicy?: TicketPricePolicy;
                krwUnpaidBillion?: number;
                investments?: ClubInvestments;
              }
            | undefined;
          if (hasEarlier && prevFin) {
            if (typeof prevFin.cashBalanceBillion === 'number') {
              nextStore.clubCashOverrides[tid] = prevFin.cashBalanceBillion;
            }
            if (typeof prevFin.ownerBudgetCapBillion === 'number') {
              nextStore.clubBudgetCapOverrides[tid] = prevFin.ownerBudgetCapBillion;
            }
            if (prevFin.investments) {
              nextStore.clubFacilityOverrides[tid] = { ...prevFin.investments };
            }
            if (prevFin.ticketPricePolicy) {
              nextStore.clubTicketPolicyOverrides![tid] = prevFin.ticketPricePolicy;
            }
            if (typeof prevFin.krwUnpaidBillion === 'number') {
              nextStore.clubKrwUnpaidOverrides![tid] = prevFin.krwUnpaidBillion;
            }
          } else {
            delete nextStore.clubCashOverrides[tid];
            delete nextStore.clubBudgetCapOverrides[tid];
            delete nextStore.clubFacilityOverrides[tid];
            delete nextStore.clubTicketPolicyOverrides![tid];
            delete nextStore.clubKrwUnpaidOverrides![tid];
          }
        } else if (latest.targetType === 'TEAM_LOGO') {
          const tid = latest.targetId as TeamId;
          const prevLogo = (latest.prevSnapshot as string | null | undefined) ?? null;
          if (prevLogo) {
            nextStore.clubLogoOverrides![tid] = prevLogo;
          } else {
            delete nextStore.clubLogoOverrides![tid];
          }
        } else if (latest.targetType === 'TEAM_NAME') {
          const tid = latest.targetId as TeamId;
          const prevName = (latest.prevSnapshot as { name: string; shortName: string; stadium?: string } | null | undefined) ?? null;
          if (prevName) nextStore.clubNameOverrides![tid] = prevName;
          else delete nextStore.clubNameOverrides![tid];
        } else if (latest.targetType === 'COACH') {
          const hasEarlier = hadEarlierEditorEdit(latest, nextStore.history);
          const prevCoach = latest.prevSnapshot as CoachEditorPatch | undefined;
          if (hasEarlier && prevCoach) {
            nextStore.coachPatches![latest.targetId] = {
              teamId: prevCoach.teamId,
              name: prevCoach.name,
              ability: prevCoach.ability,
              tacticalRating: prevCoach.tacticalRating,
              developmentRating: prevCoach.developmentRating,
              subRatings: prevCoach.subRatings,
            };
          } else {
            delete nextStore.coachPatches![latest.targetId];
          }
        } else if (latest.targetType === 'RETIRED_NUMBER') {
          const prevActions = nextStore.retiredNumberActions ?? [];
          nextStore.retiredNumberActions = prevActions.slice(0, Math.max(0, prevActions.length - 1));
        }
        const rebuilt = createNewCareer({
          teamId: 'LG',
          seed: 2027,
          skipPreGameEditor: false,
          preGameEditorStoreOverride: nextStore,
        });
        rebuilt.editorHistory = [...nextStore.history];
        persistPreGameUpdate(rebuilt, nextStore);
        notify(`직전 프리게임 변경 취소 완료: ${latest.summary}`, 'info');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : '변경 취소 오류', 'error');
    }
  };

  // Restore single player to original DB
  const handleRestoreSinglePlayer = () => {
    if (!selectedPlayerId) return;
    try {
      if (mode === 'INGAME') {
        const nextCareer = restoreSinglePlayerOriginalInCareer(activeCareer, selectedPlayerId);
        onUpdateCareer?.(nextCareer, activeCareer);
        notify('선택한 선수를 에디터 수정 전 원본 상태로 복구했습니다.', 'success');
      } else {
        const nextStore: PreGameEditorStore = {
          ...preGameStore,
          updatedAt: new Date().toISOString(),
          playerPatches: { ...preGameStore.playerPatches },
          createdPlayers: preGameStore.createdPlayers.filter((p) => p.id !== selectedPlayerId),
          history: preGameStore.history.filter((h) => h.targetId !== selectedPlayerId),
        };
        delete nextStore.playerPatches[selectedPlayerId];
        const rebuilt = createNewCareer({
          teamId: 'LG',
          seed: 2027,
          skipPreGameEditor: false,
          preGameEditorStoreOverride: nextStore,
        });
        rebuilt.editorHistory = [...nextStore.history];
        persistPreGameUpdate(rebuilt, nextStore);
        notify('선택한 선수를 원본 DB 상태로 복구했습니다.', 'success');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : '원본 복구 오류', 'error');
    }
  };

  // Restore ALL edits to original
  const handleRestoreAllOriginals = () => {
    setPendingConfirm({
      title: mode === 'PREGAME' ? '프리게임 에디터 전체 원본 복구' : '인게임 에디터 전체 원본 복구',
      subtitle:
        mode === 'PREGAME'
          ? '프리게임 에디터에 저장된 모든 선수·신규 생성·해외파·구단 재정 수정 사항을 초기화합니다.'
          : '현재 세이브에서 인게임 에디터로 수정한 모든 선수·해외파·구단 재정을 최초 수정 전 원본으로 되돌립니다.',
      diffs: [
        {
          field: 'resetAll',
          label: '복구 대상',
          before: `수정 내역 ${historyList.length}건 적용 중`,
          after: '원본 DB / 수정 전 상태 복구',
        },
      ],
      onConfirm: () => {
        try {
          if (mode === 'INGAME') {
            const restored = restoreAllEditorOriginalsInCareer(activeCareer);
            syncActiveTeamIdentityWithPatch(
              restored.customTeamLogos ?? {},
              restored.customTeamNames ?? {}
            );
            onUpdateCareer?.(restored, activeCareer);
          } else {
            const empty = resetPreGameEditorStore();
            const rebuilt = createNewCareer({ teamId: 'LG', seed: 2027, skipPreGameEditor: true });
            persistPreGameUpdate(rebuilt, empty);
          }
          setPendingConfirm(null);
          notify('모든 에디터 수정 사항이 원본으로 복구되었습니다.', 'success');
        } catch (err) {
          setPendingConfirm(null);
          notify(err instanceof Error ? err.message : '전체 복구 오류', 'error');
        }
      },
    });
  };

  const gmDismissalDisabled = Boolean(
    mode === 'INGAME' ? activeCareer.gmDismissalDisabled : preGameStore.gmDismissalDisabled
  );
  const handleToggleGmDismissal = () => {
    const enabled = !gmDismissalDisabled;
    if (mode === 'INGAME') {
      const nextCareer: CareerSave = structuredClone(activeCareer);
      nextCareer.gmDismissalDisabled = enabled;
      nextCareer.updatedAt = new Date().toISOString();
      const revoked = revokeGmDismissalIfProtectedInPlace(nextCareer);
      onUpdateCareer?.(nextCareer, activeCareer);
      notify(
        enabled
          ? `해고 금지 모드를 켰습니다.${revoked ? ' 받은 해임 통보도 취소되었습니다.' : ''}`
          : '해고 금지 모드를 껐습니다.',
        'success'
      );
      return;
    }
    const nextStore: PreGameEditorStore = {
      ...preGameStore,
      gmDismissalDisabled: enabled,
      updatedAt: new Date().toISOString(),
    };
    if (!tryPersistPreGameUpdate({ ...activeCareer, gmDismissalDisabled: enabled || undefined }, nextStore)) return;
    notify(
      enabled ? '새 게임에 해고 금지 모드를 적용합니다.' : '새 게임의 해고 금지 모드를 해제했습니다.',
      'success'
    );
  };

  const mlbPostingLimit = normalizeMlbPostingLimit(
    mode === 'INGAME' ? activeCareer.maxMlbPostingsPerSeason : preGameStore.maxMlbPostingsPerSeason
  );
  const handleChangeMlbPostingLimit = (value: number) => {
    const limit = normalizeMlbPostingLimit(value);
    if (limit === mlbPostingLimit) return;
    if (mode === 'INGAME') {
      const nextCareer: CareerSave = structuredClone(activeCareer);
      nextCareer.maxMlbPostingsPerSeason = limit;
      nextCareer.updatedAt = new Date().toISOString();
      onUpdateCareer?.(nextCareer, activeCareer);
      notify(`한 시즌 APB 포스팅 한도를 ${limit}명으로 변경했습니다.`, 'success');
      return;
    }
    const saved = tryPersistPreGameUpdate(
      { ...activeCareer, maxMlbPostingsPerSeason: limit },
      { ...preGameStore, maxMlbPostingsPerSeason: limit, updatedAt: new Date().toISOString() }
    );
    if (!saved) return;
    notify(`새 게임의 한 시즌 APB 포스팅 한도를 ${limit}명으로 설정했습니다.`, 'success');
  };

  const editorNoInjuries = Boolean(
    mode === 'INGAME' ? activeCareer.editorNoInjuries : preGameStore.editorNoInjuries
  );
  const editorForceTrades = Boolean(
    mode === 'INGAME' ? activeCareer.editorForceTrades : preGameStore.editorForceTrades
  );
  const editorRevealAllRatings = Boolean(
    mode === 'INGAME' ? activeCareer.editorRevealAllRatings : preGameStore.editorRevealAllRatings
  );

  const handleToggleSandboxRule = (
    key: 'editorNoInjuries' | 'editorForceTrades' | 'editorRevealAllRatings',
    label: string
  ) => {
    const currentVal = Boolean(mode === 'INGAME' ? activeCareer[key] : preGameStore[key]);
    const enabled = !currentVal;
    if (mode === 'INGAME') {
      const nextCareer: CareerSave = structuredClone(activeCareer);
      nextCareer[key] = enabled || undefined;
      nextCareer.updatedAt = new Date().toISOString();
      onUpdateCareer?.(nextCareer, activeCareer);
      notify(`${label}을(를) ${enabled ? '켰습니다' : '껐습니다'}.`, 'success');
      return;
    }
    const nextStore: PreGameEditorStore = {
      ...preGameStore,
      [key]: enabled,
      updatedAt: new Date().toISOString(),
    };
    if (!tryPersistPreGameUpdate({ ...activeCareer, [key]: enabled || undefined }, nextStore)) return;
    notify(
      enabled ? `새 게임에 ${label}을(를) 적용합니다.` : `새 게임의 ${label}을(를) 해제했습니다.`,
      'success'
    );
  };

  const activeSandboxRulesCount =
    (gmDismissalDisabled ? 1 : 0) +
    (editorNoInjuries ? 1 : 0) +
    (editorForceTrades ? 1 : 0) +
    (editorRevealAllRatings ? 1 : 0);

  const handleApplyPlayerQuickPreset = (
    preset: 'HEAL' | 'MAX_POTENTIAL' | 'PRIME_25' | 'MILITARY_DONE' | 'FREE_AGENT'
  ) => {
    if (!playerDraft) return;
    const clamp100 = (v: number) => Math.max(1, Math.min(100, Math.round(v)));
    if (preset === 'HEAL') {
      setPlayerDraft({
        ...playerDraft,
        hasInjury: false,
        injuryDaysRemaining: 0,
        fatigue: 0,
        form: 5,
        morale: '만족',
        dissatisfaction: 0,
      });
      notify('완전 회복 프리셋이 초안에 반영되었습니다. 상단 저장 버튼을 눌러 확정하세요.', 'info');
      return;
    }
    if (preset === 'MAX_POTENTIAL') {
      const target = Math.max(playerDraft.ability, playerDraft.potential);
      const delta = target - playerDraft.ability;
      setPlayerDraft({
        ...playerDraft,
        ability: target,
        potential: target,
        contactProxy: clamp100(playerDraft.contactProxy + delta),
        powerProxy: clamp100(playerDraft.powerProxy + delta),
        eyeProxy: clamp100(playerDraft.eyeProxy + delta),
        speedProxy: clamp100(playerDraft.speedProxy + Math.round(delta * 0.6)),
        defenseProxy: clamp100(playerDraft.defenseProxy + Math.round(delta * 0.7)),
        stuffProxy: clamp100(playerDraft.stuffProxy + delta),
        controlProxy: clamp100(playerDraft.controlProxy + delta),
        movementProxy: clamp100(playerDraft.movementProxy + delta),
        staminaProxy: clamp100(playerDraft.staminaProxy + Math.round(delta * 0.6)),
      });
      notify(`잠재력 만개 (OVR ${target}) 프리셋이 초안에 반영되었습니다. 상단 저장 버튼을 눌러 확정하세요.`, 'info');
      return;
    }
    if (preset === 'PRIME_25') {
      const mmdd = /^\d{4}-\d{2}-\d{2}$/.test(playerDraft.birthDate)
        ? playerDraft.birthDate.slice(5)
        : '05-15';
      const targetYear = (activeCareer.season || 2027) - 25;
      setPlayerDraft({
        ...playerDraft,
        birthDate: `${targetYear}-${mmdd}`,
        fatigue: 0,
        form: 3,
      });
      notify(`25세 전성기(${targetYear}-${mmdd}) 프리셋이 초안에 반영되었습니다. 상단 저장 버튼을 눌러 확정하세요.`, 'info');
      return;
    }
    if (preset === 'MILITARY_DONE') {
      setPlayerDraft({
        ...playerDraft,
        militaryStatus: '군필',
        militaryDischargeDate: '',
        rosterTier: playerDraft.rosterTier === '대기' ? '1군' : playerDraft.rosterTier,
      });
      notify('군필 전환 프리셋이 초안에 반영되었습니다. 상단 저장 버튼을 눌러 확정하세요.', 'info');
      return;
    }
    if (preset === 'FREE_AGENT') {
      setPlayerDraft({
        ...playerDraft,
        rosterTier: 'FA',
        isFAEligible: true,
        yearsRemaining: 0,
      });
      notify('즉시 FA 전환 프리셋이 초안에 반영되었습니다. 상단 저장 버튼을 눌러 확정하세요.', 'info');
    }
  };

  const handleSaveSeasonStats = () => {
    if (mode !== 'INGAME' || !selectedPlayerId || !playerDraft) return;
    try {
      const patch =
        playerDraft.role === '타자' && seasonBatterDraft
          ? ({ kind: '타자', stats: seasonBatterDraft } as const)
          : playerDraft.role === '투수' && seasonPitcherDraft
            ? ({ kind: '투수', stats: seasonPitcherDraft } as const)
            : null;
      if (!patch) return;
      const { nextCareer, logEntry } = applyPlayerSeasonStatsEditInCareer(
        activeCareer,
        selectedPlayerId,
        patch
      );
      onUpdateCareer?.(nextCareer, activeCareer);
      notify(`${logEntry.summary} 완료`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '시즌 성적 저장 오류', 'error');
    }
  };

  const handleExportPreGamePreset = () => {
    try {
      const json = JSON.stringify(preGameStore, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `KPB_pregame_editor_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notify('프리게임 에디터 프리셋 JSON 파일을 내보냈습니다.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'JSON 내보내기 오류', 'error');
    }
  };

  const handleImportPreGamePreset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<PreGameEditorStore>;
      if (!parsed || typeof parsed !== 'object' || (!parsed.playerPatches && !parsed.createdPlayers && !parsed.clubNameOverrides)) {
        throw new Error('올바른 KPB 프리게임 에디터 프리셋 JSON 파일이 아닙니다.');
      }
      const nextStore: PreGameEditorStore = {
        ...createEmptyPreGameEditorStore(),
        ...parsed,
        version: 1,
        updatedAt: new Date().toISOString(),
        playerPatches: parsed.playerPatches ?? {},
        createdPlayers: Array.isArray(parsed.createdPlayers) ? parsed.createdPlayers : [],
        overseasPatches: parsed.overseasPatches ?? {},
        coachPatches: parsed.coachPatches ?? {},
        retiredNumberActions: Array.isArray(parsed.retiredNumberActions) ? parsed.retiredNumberActions : [],
        clubCashOverrides: parsed.clubCashOverrides ?? {},
        clubBudgetCapOverrides: parsed.clubBudgetCapOverrides ?? {},
        clubFacilityOverrides: parsed.clubFacilityOverrides ?? {},
        clubTicketPolicyOverrides: parsed.clubTicketPolicyOverrides ?? {},
        clubKrwUnpaidOverrides: parsed.clubKrwUnpaidOverrides ?? {},
        clubLogoOverrides: parsed.clubLogoOverrides ?? {},
        clubNameOverrides: parsed.clubNameOverrides ?? {},
        history: Array.isArray(parsed.history) ? parsed.history : [],
      };
      const rebuilt = createNewCareer({
        teamId: 'LG',
        seed: 2027,
        skipPreGameEditor: false,
        preGameEditorStoreOverride: nextStore,
      });
      rebuilt.editorHistory = [...nextStore.history];
      syncActiveTeamIdentityWithPatch(nextStore.clubLogoOverrides, nextStore.clubNameOverrides);
      persistPreGameUpdate(rebuilt, nextStore);
      notify(`프리게임 에디터 프리셋(${file.name})을 불러와 적용했습니다.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '프리셋 JSON 불러오기 오류', 'error');
    }
  };

  const historyList = mode === 'INGAME' ? activeCareer.editorHistory ?? [] : preGameStore.history;
  const totalChangesCount =
    mode === 'PREGAME'
      ? countPreGameEditorChanges(preGameStore)
      : Object.keys(activeCareer.editorOriginals?.players ?? {}).length +
        Object.keys(activeCareer.editorOriginals?.overseas ?? {}).length +
        Object.keys(activeCareer.editorOriginals?.coaches ?? {}).length +
        Object.keys(activeCareer.editorOriginals?.teamLogos ?? {}).length +
        Object.keys(activeCareer.editorOriginals?.teamNames ?? {}).length +
        (activeCareer.editorOriginals?.finances ? 1 : 0);

  const activeCustomTeamLogosMap =
    mode === 'PREGAME'
      ? preGameStore.clubLogoOverrides ?? {}
      : activeCareer.customTeamLogos ?? {};
  const activeCustomTeamNamesMap =
    mode === 'PREGAME'
      ? preGameStore.clubNameOverrides ?? {}
      : activeCareer.customTeamNames ?? {};
  const customizedLogoCount = Object.values(activeCustomTeamLogosMap).filter(
    (v) => typeof v === 'string' && v.trim().length > 0
  ).length;

  const isPlayerEdited = (pid: string) =>
    mode === 'PREGAME'
      ? Boolean(preGameStore.playerPatches[pid] || preGameStore.createdPlayers.some((c) => c.id === pid))
      : Boolean(activeCareer.editorOriginals?.players && pid in activeCareer.editorOriginals.players);

  const currentPlayerValidation = useMemo(() => {
    if (!playerDraft) return null;
    const orig = activeCareer.players[playerDraft.id];
    if (!orig) return null;
    return validatePlayerEditorDraft(activeCareer, orig, playerDraft);
  }, [activeCareer, playerDraft]);

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="gm-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl team-accent-soft border flex items-center justify-center shrink-0">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-black tracking-tight">
                {mode === 'PREGAME'
                  ? 'KPB GM 2027 프리게임 에디터'
                  : 'KPB GM 2027 인게임 에디터'}
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  mode === 'PREGAME'
                    ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                }`}
              >
                {mode === 'PREGAME' ? '새 게임 초기 데이터 전용' : '현재 세이브 전용 · 즉시 연동'}
              </span>
              {totalChangesCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 font-mono-stats text-[10px] font-bold">
                  수정 {totalChangesCount}건 적용 중
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {mode === 'PREGAME'
                ? '10개 구단·선수 프로필 사진·구단 로고·1/2군·상무·FA·해외파·신규 선수·초기 재정을 수정하며, 기존 세이브는 건드리지 않고 새 게임에만 적용됩니다.'
                : '현재 세이브의 선수 프로필 사진·구단 로고·능력치·포지션·보직·병역·계약·재정을 실시간 수정하고 모든 화면에 즉시 반영합니다.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={historyList.length === 0}
            onClick={handleUndoLast}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>직전 취소</span>
          </button>
          <button
            type="button"
            disabled={totalChangesCount === 0 && historyList.length === 0}
            onClick={handleRestoreAllOriginals}
            className="px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 disabled:opacity-40 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>전체 원본 복구</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <X className="w-3.5 h-3.5" />
              <span>닫기</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-tab Bar */}
      <div className="gm-subtab-bar p-1.5 flex flex-wrap items-center gap-1 text-xs">
        {[
          { id: 'players' as const, label: '선수 검색 · 수정', icon: Users },
          { id: 'create' as const, label: '신규 선수 생성', icon: UserPlus },
          {
            id: 'logos' as const,
            label: customizedLogoCount > 0 ? `구단명 · 로고 (${customizedLogoCount})` : '구단명 · 로고',
            icon: ImageIcon,
          },
          { id: 'finances' as const, label: '구단 재정 · 예산', icon: Coins },
          { id: 'coaches' as const, label: '코치 · FA 코치', icon: Users },
          {
            id: 'leagueTools' as const,
            label: mode === 'PREGAME' ? '영구결번' : '드래프트 · 영구결번',
            icon: GraduationCap,
          },
          ...(mode === 'INGAME'
            ? [
                { id: 'clubTools' as const, label: '구단 일괄 · 구장', icon: Building2 },
                { id: 'retired' as const, label: '은퇴 선수 진로', icon: History },
              ]
            : []),
          {
            id: 'rules' as const,
            label:
              activeSandboxRulesCount > 0
                ? `게임 설정 (${activeSandboxRulesCount}개 ON)`
                : '게임 설정',
            icon: Sliders,
          },
          { id: 'history' as const, label: `수정 내역 · 복구 (${historyList.length})`, icon: History },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                active
                  ? 'team-accent-bg shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {localNotice && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            localNotice.type === 'err'
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
          }`}
        >
          <span>{localNotice.text}</span>
          <button type="button" onClick={() => setLocalNotice(null)} className="opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================= TAB 1: 선수 검색 · 수정 ================= */}
      {subTab === 'players' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Panel: Search & Compact Player List */}
          <div className="lg:col-span-4 gm-card p-3.5 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="선수명 · 구단 · 포지션 · 등번호 검색"
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            {/* Scope Filter Pills */}
            <div className="flex flex-wrap gap-1 text-[11px]">
              {(['ALL', '1군', '2군', '육성', '상무', 'FA', '해외'] as ScopeFilter[]).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setScopeFilter(sc)}
                  className={`px-2 py-1 rounded-md font-bold transition-colors ${
                    scopeFilter === sc
                      ? 'team-accent-bg'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {sc === 'ALL' ? '전체' : sc}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <select
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value as TeamId | 'ALL')}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
              >
                <option value="ALL">전체 {editorTeamIds.length}개 구단</option>
                {editorTeamIds.map((tid) => (
                  <option key={tid} value={tid}>
                    {KBO_TEAMS[tid].name}
                  </option>
                ))}
              </select>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'ALL' | '타자' | '투수')}
                className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
              >
                <option value="ALL">투수 · 타자 전체</option>
                <option value="타자">타자</option>
                <option value="투수">투수</option>
              </select>
            </div>

            <div className="text-[11px] font-mono-stats text-slate-500 flex items-center justify-between pt-0.5">
              <span>
                KBO {filteredKboPlayers.length}명
                {filteredOverseasPlayers.length > 0 ? ` · 해외 ${filteredOverseasPlayers.length}명` : ''}
              </span>
              <span>클릭해 편집</span>
            </div>

            <div className="max-h-[540px] overflow-y-auto overscroll-contain divide-y divide-slate-100 dark:divide-slate-800/80 border border-slate-200/80 dark:border-slate-800 rounded-lg">
              {(() => {
                const visibleList = filteredKboPlayers.slice(0, 120);
                const nameFreq = new Map<string, number>();
                for (const pl of visibleList) {
                  nameFreq.set(pl.name, (nameFreq.get(pl.name) ?? 0) + 1);
                }
                return visibleList.map((p) => {
                  const active = selectedPlayerId === p.id;
                  const edited = isPlayerEdited(p.id);
                  const isHomonym = (nameFreq.get(p.name) ?? 0) > 1;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectKboPlayer(p)}
                      className={`w-full px-2.5 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                        active
                          ? 'team-accent-soft font-bold'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <TeamLogo teamId={p.teamId} size="xs" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold truncate">{p.name}</span>
                            {p.uniformNumber !== undefined && (
                              <span className="text-[10px] font-mono-stats text-slate-400">#{p.uniformNumber}</span>
                            )}
                            {isHomonym && (
                              <span
                                title={`동명이인 구분 ID: ${p.id}`}
                                className="px-1 py-px rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[9px] font-bold shrink-0"
                              >
                                {p.age}세
                              </span>
                            )}
                            {edited && (
                              <span className="px-1 py-px rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[9px] font-extrabold">
                                수정됨
                              </span>
                            )}
                            {p.licensedPhotoUrl && (
                              <span
                                title="사용자 등록 프로필 사진"
                                className="px-1 py-px rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9px] font-bold"
                              >
                                사진
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {KBO_TEAMS[p.teamId].shortName} · {formatCompactPlayerPosition(p, 1)}
                            {p.role === '투수' && p.pitchRole ? `(${p.pitchRole})` : ''} ·{' '}
                            {isMilitaryServing(p.militaryStatus) ? '상무복무' : p.rosterTier} · {p.age}세
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-stats text-[11px] font-bold shrink-0">
                        {p.ability}
                        <span className="text-slate-400 font-normal">/{p.potential}</span>
                      </span>
                    </button>
                  );
                });
              })()}

              {filteredOverseasPlayers.map((ov) => {
                const active = selectedOverseasId === ov.permanentId;
                return (
                  <button
                    key={ov.permanentId}
                    type="button"
                    onClick={() => handleSelectOverseasPlayer(ov)}
                    className={`w-full px-2.5 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                      active
                        ? 'team-accent-soft font-bold'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Globe2 className="w-4 h-4 text-sky-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold truncate">{ov.name}</span>
                          <span className="px-1 py-px rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[9px] font-bold">
                            {ov.league}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {ov.clubName} · {ov.position} · {ov.age}세
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-stats text-[11px] font-bold shrink-0">
                      {ov.ability}/{ov.potential}
                    </span>
                  </button>
                );
              })}

              {filteredKboPlayers.length === 0 && filteredOverseasPlayers.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500">
                  검색 조건에 맞는 선수가 없습니다.
                </div>
              )}
            </div>
          </div>

          {/* Right Panel: Selected Player / Overseas Editor */}
          <div className="lg:col-span-8 gm-card p-4 space-y-4">
            {playerDraft ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    {(() => {
                      const origPl = activeCareer.players[playerDraft.id];
                      const previewPl: Player = origPl
                        ? {
                            ...origPl,
                            name: playerDraft.name || origPl.name,
                            teamId: playerDraft.teamId,
                            rosterTier: playerDraft.rosterTier,
                            militaryStatus: playerDraft.militaryStatus,
                            uniformNumber:
                              playerDraft.uniformNumber === '' ? undefined : Number(playerDraft.uniformNumber),
                            licensedPhotoUrl: playerDraft.licensedPhotoUrl.trim() || undefined,
                            editorPhoto: nextEditorPhotoFlag(origPl, playerDraft.licensedPhotoUrl),
                          }
                        : activeCareer.players[Object.keys(activeCareer.players)[0]];
                      return (
                        <PlayerPortrait
                          player={previewPl}
                          season={activeCareer.season}
                          size="sm"
                          showTeamBadge={true}
                          showSourceTag={false}
                        />
                      );
                    })()}
                    <div>
                      <div className="flex items-center gap-2">
                        <TeamLogo teamId={playerDraft.teamId} size="xs" />
                        <span className="text-base font-black">{playerDraft.name || '(이름 미입력)'}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono-stats text-xs font-bold">
                          {playerDraft.position}
                        </span>
                        <span className="font-mono-stats text-xs font-bold team-accent-text">
                          OVR {playerDraft.ability} / POT {playerDraft.potential}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono-stats">
                        ID: {playerDraft.id} · {KBO_TEAMS[playerDraft.teamId].name} · {playerDraft.rosterTier}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isPlayerEdited(playerDraft.id) && (
                      <button
                        type="button"
                        onClick={handleRestoreSinglePlayer}
                        className="px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>이 선수 원본 복구</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleReviewPlayerSave}
                      className="px-3.5 py-1.5 rounded-lg team-accent-btn text-xs font-black inline-flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>
                        변경 전후 비교 · 저장
                        {currentPlayerValidation && currentPlayerValidation.diffs.length > 0
                          ? ` (${currentPlayerValidation.diffs.length})`
                          : ''}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Quick Action Preset Bar */}
                <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px]">
                  <span className="font-black text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 mr-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    원클릭 프리셋
                  </span>
                  {(
                    [
                      ['HEAL', '완전 회복 (부상·피로·사기)', 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'],
                      ['MAX_POTENTIAL', '잠재력 만개', 'border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'],
                      ['PRIME_25', '25세 전성기', 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300'],
                      ['MILITARY_DONE', '군필 전환', 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300'],
                      ['FREE_AGENT', '즉시 FA', 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'],
                    ] as const
                  ).map(([key, label, cls]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleApplyPlayerQuickPreset(key)}
                      className={`px-2 py-1 rounded-lg border font-bold hover:brightness-95 dark:hover:brightness-110 transition ${cls}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Inner Edit Section Tabs */}
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {[
                    { id: 'bio' as const, label: '프로필 · 신체 · 등번호' },
                    { id: 'ratings' as const, label: '오버롤 · 포텐셜 · 세부 능력치' },
                    { id: 'position' as const, label: playerDraft.role === '타자' ? '포지션 · 숙련도 (0~100)' : '투수 보직 · 포지션' },
                    { id: 'contract' as const, label: '소속 · 병역 · 계약 · 부상 · 특성' },
                    ...(mode === 'INGAME' ? [{ id: 'stats' as const, label: `${activeCareer.season}시즌 성적` }] : []),
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setPlayerEditSection(s.id)}
                      className={`px-3 py-1.5 rounded-lg border font-bold transition-colors ${
                        playerEditSection === s.id
                          ? 'team-accent-soft team-accent-border'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                {/* Section 1: Bio & Physical + Profile Photo */}
                {playerEditSection === 'bio' && (
                  <div className="space-y-4">
                    {/* 선수 프로필 사진 변경 패널 */}
                    {(() => {
                      const origPl = activeCareer.players[playerDraft.id];
                      const previewPl: Player = origPl
                        ? {
                            ...origPl,
                            name: playerDraft.name || origPl.name,
                            teamId: playerDraft.teamId,
                            rosterTier: playerDraft.rosterTier,
                            militaryStatus: playerDraft.militaryStatus,
                            uniformNumber:
                              playerDraft.uniformNumber === '' ? undefined : Number(playerDraft.uniformNumber),
                            licensedPhotoUrl: playerDraft.licensedPhotoUrl.trim() || undefined,
                            editorPhoto: nextEditorPhotoFlag(origPl, playerDraft.licensedPhotoUrl),
                          }
                        : activeCareer.players[Object.keys(activeCareer.players)[0]];
                      const hasCustomPhoto = playerDraft.licensedPhotoUrl.trim().length > 0;
                      const isDataUrl = /^data:image\//i.test(playerDraft.licensedPhotoUrl.trim());
                      return (
                        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col sm:flex-row items-start sm:items-center gap-4 text-xs">
                          <PlayerPortrait
                            player={previewPl}
                            season={activeCareer.season}
                            size="lg"
                            showTeamBadge={true}
                            showSourceTag={true}
                          />
                          <div className="flex-1 min-w-0 space-y-2.5 w-full">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                                  <Camera className="w-3.5 h-3.5 team-accent-text" />
                                  <span>선수 프로필 사진 변경</span>
                                  {hasCustomPhoto && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                      {formatEditorImageSummary(playerDraft.licensedPhotoUrl)}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  PNG(투명 배경 권장)·JPG·WebP 파일을 업로드하거나 이미지 URL을 입력한 뒤 상단 저장을 누르면 선수단·카드·상세 화면에 즉시 반영됩니다.
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <label className="px-3 py-1.5 rounded-lg team-accent-btn font-bold inline-flex items-center gap-1.5 cursor-pointer">
                                <Upload className="w-3.5 h-3.5" />
                                <span>
                                  {uploadingMediaKey === 'player-edit'
                                    ? '이미지 처리 중...'
                                    : '이미지 파일 업로드'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                                  disabled={uploadingMediaKey === 'player-edit'}
                                  onChange={(e) => void handlePlayerPhotoFileChange(e, 'edit')}
                                  className="hidden"
                                />
                              </label>
                              {hasCustomPhoto && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPlayerDraft({ ...playerDraft, licensedPhotoUrl: '' });
                                    setPlayerPhotoUrlInput('');
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold inline-flex items-center gap-1 hover:bg-rose-500/20"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>기본 사진으로 복원</span>
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <div className="relative flex-1 min-w-0">
                                <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                  type="text"
                                  value={playerPhotoUrlInput}
                                  onChange={(e) => setPlayerPhotoUrlInput(e.target.value)}
                                  placeholder={
                                    isDataUrl
                                      ? '업로드된 이미지 적용 중 (URL로 덮어쓰려면 https://... 입력)'
                                      : '또는 이미지 URL 입력 (예: https://... 또는 /portraits/...)'
                                  }
                                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                                />
                              </div>
                              <button
                                type="button"
                                disabled={!playerPhotoUrlInput.trim()}
                                onClick={() => {
                                  const nextUrl = playerPhotoUrlInput.trim();
                                  if (!isValidEditorImageUrl(nextUrl)) {
                                    notify('올바른 이미지 URL(https:// 또는 /경로)을 입력해 주세요.', 'error');
                                    return;
                                  }
                                  setPlayerDraft({ ...playerDraft, licensedPhotoUrl: nextUrl });
                                  notify('URL 프로필 사진이 미리보기에 반영되었습니다. 상단 저장을 눌러 확정하세요.', 'success');
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 font-bold shrink-0 text-[11px]"
                              >
                                URL 적용
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">선수 이름</span>
                      <input
                        type="text"
                        value={playerDraft.name}
                        onChange={(e) => setPlayerDraft({ ...playerDraft, name: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">
                        생년월일 (1950~{maxEditorBirthYear})
                      </span>
                      <input
                        type="text"
                        value={playerDraft.birthDate}
                        onChange={(e) => setPlayerDraft({ ...playerDraft, birthDate: e.target.value })}
                        placeholder={`예: ${defaultNewBirthDate}`}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">등번호</span>
                      <input
                        type="number"
                        min={0}
                        max={199}
                        value={playerDraft.uniformNumber}
                        onChange={(e) =>
                          setPlayerDraft({
                            ...playerDraft,
                            uniformNumber: e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">국적</span>
                      <input
                        type="text"
                        value={playerDraft.nationality}
                        onChange={(e) => setPlayerDraft({ ...playerDraft, nationality: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">신분 구분</span>
                      <select
                        value={playerDraft.category}
                        onChange={(e) => {
                          const nextCategory = e.target.value as Player['category'];
                          const wasForeign = playerDraft.category !== '국내';
                          const isNextForeign = nextCategory !== '국내';
                          let nextAnnual = playerDraft.annualSalary;
                          let nextBonus = playerDraft.signingBonus;
                          if (!wasForeign && isNextForeign) {
                            // 억 원 -> USD 변환 (1억 ≈ $74,000)
                            nextAnnual = Math.max(50_000, Math.round((playerDraft.annualSalary * 100_000_000) / 1350));
                            nextBonus = Math.max(0, Math.round((playerDraft.signingBonus * 100_000_000) / 1350));
                          } else if (wasForeign && !isNextForeign) {
                            // USD -> 억 원 변환
                            nextAnnual = Number(Math.max(0.3, (playerDraft.annualSalary * 1350) / 100_000_000).toFixed(2));
                            nextBonus = Number(Math.max(0, (playerDraft.signingBonus * 1350) / 100_000_000).toFixed(2));
                          }
                          setPlayerDraft({
                            ...playerDraft,
                            category: nextCategory,
                            annualSalary: nextAnnual,
                            signingBonus: nextBonus,
                            militaryStatus: isNextForeign ? '해당 없음' : playerDraft.militaryStatus,
                          });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="국내">국내</option>
                        <option value="외국인">외국인</option>
                        <option value="아시아쿼터">아시아쿼터</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">신장 (cm)</span>
                      <input
                        type="number"
                        min={150}
                        max={220}
                        value={playerDraft.heightCm}
                        onChange={(e) =>
                          setPlayerDraft({
                            ...playerDraft,
                            heightCm: e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">체중 (kg)</span>
                      <input
                        type="number"
                        min={50}
                        max={155}
                        value={playerDraft.weightKg}
                        onChange={(e) =>
                          setPlayerDraft({
                            ...playerDraft,
                            weightKg: e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">투구손</span>
                      <select
                        value={playerDraft.throws}
                        onChange={(e) => setPlayerDraft({ ...playerDraft, throws: e.target.value as 'L' | 'R' | '' })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="">미확인</option>
                        <option value="R">우투 (R)</option>
                        <option value="L">좌투 (L)</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">타격손</span>
                      <select
                        value={playerDraft.bats}
                        onChange={(e) => setPlayerDraft({ ...playerDraft, bats: e.target.value as 'L' | 'R' | 'S' | '' })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="">미확인</option>
                        <option value="R">우타 (R)</option>
                        <option value="L">좌타 (L)</option>
                        <option value="S">양타 (S)</option>
                      </select>
                    </label>
                    {activeCareer.players[playerDraft.id]?.pitchRepertoire && (
                      <label className="space-y-1">
                        <span className="font-bold text-slate-600 dark:text-slate-300">투구폼</span>
                        <select
                          value={playerDraft.armSlot ?? ''}
                          onChange={(e) =>
                            setPlayerDraft({ ...playerDraft, armSlot: e.target.value as PlayerEditorDraft['armSlot'] })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="">기본 (오버핸드·쓰리쿼터 구분 없음)</option>
                          {ALL_ARM_SLOTS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">출신 학교</span>
                      <input
                        type="text"
                        value={playerDraft.school ?? ''}
                        onChange={(e) => setPlayerDraft({ ...playerDraft, school: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">입단(드래프트) 연도</span>
                      <input
                        type="number"
                        value={playerDraft.draftYear ?? ''}
                        onChange={(e) =>
                          setPlayerDraft({ ...playerDraft, draftYear: e.target.value === '' ? '' : Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">1군 데뷔 연도</span>
                      <input
                        type="number"
                        value={playerDraft.debutYear ?? ''}
                        onChange={(e) =>
                          setPlayerDraft({ ...playerDraft, debutYear: e.target.value === '' ? '' : Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                      />
                    </label>
                    </div>
                  </div>
                )}

                {/* Section 2: OVR / POT / OOTP Detailed Sub-Ratings */}
                {playerEditSection === 'ratings' && (() => {
                  const ootp = playerDraft.ootpRatings;
                  const updateOotp = (updater: (prev: typeof ootp) => typeof ootp) => {
                    setPlayerDraft({ ...playerDraft, ootpRatings: updater(ootp) });
                  };
                  const handleRecalcOvrPot = () => {
                    if (playerDraft.role === '타자' && ootp.batting) {
                      const nextOvr = computeOotpBatterOverall(
                        ootp.batting,
                        ootp.defense,
                        ootp.baserunning,
                        playerDraft.position,
                        'cur',
                        playerDraft.positionProficiency[playerDraft.position] ?? 85
                      );
                      const nextPot = Math.max(
                        nextOvr,
                        computeOotpBatterOverall(
                          ootp.batting,
                          ootp.defense,
                          ootp.baserunning,
                          playerDraft.position,
                          'pot'
                        )
                      );
                      setPlayerDraft({ ...playerDraft, ability: nextOvr, potential: nextPot });
                    } else if (playerDraft.role === '투수' && ootp.pitching) {
                      const isSp = playerDraft.position === 'SP' || playerDraft.pitchRole === '선발';
                      const nextOvr = computeOotpPitcherOverall(ootp.pitching, isSp, 'cur');
                      const nextPot = Math.max(nextOvr, computeOotpPitcherOverall(ootp.pitching, isSp, 'pot'));
                      setPlayerDraft({ ...playerDraft, ability: nextOvr, potential: nextPot });
                    }
                  };
                  return (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                      <label className="space-y-1">
                        <div className="flex justify-between font-bold">
                          <span>오버롤 (OVR)</span>
                          <span className="font-mono-stats team-accent-text">{playerDraft.ability}</span>
                        </div>
                        <input
                          type="range"
                          min={25}
                          max={99}
                          value={playerDraft.ability}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setPlayerDraft({
                              ...playerDraft,
                              ability: v,
                              potential: Math.max(v, playerDraft.potential),
                            });
                          }}
                          className="w-full accent-orange-600"
                        />
                        <input
                          type="number"
                          min={1}
                          max={99}
                          value={playerDraft.ability}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setPlayerDraft({
                              ...playerDraft,
                              ability: v,
                              potential: Math.max(v, playerDraft.potential),
                            });
                          }}
                          className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats"
                        />
                      </label>
                      <label className="space-y-1">
                        <div className="flex justify-between font-bold">
                          <span>포텐셜 (POT)</span>
                          <span className="font-mono-stats text-emerald-600 dark:text-emerald-400">{playerDraft.potential}</span>
                        </div>
                        <input
                          type="range"
                          min={playerDraft.ability}
                          max={99}
                          value={playerDraft.potential}
                          onChange={(e) => setPlayerDraft({ ...playerDraft, potential: Number(e.target.value) })}
                          className="w-full accent-emerald-600"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={playerDraft.potential}
                            onChange={(e) => setPlayerDraft({ ...playerDraft, potential: Number(e.target.value) })}
                            className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats"
                          />
                          <button
                            type="button"
                            onClick={handleRecalcOvrPot}
                            className="px-2.5 py-1 rounded border border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-bold text-[11px] hover:bg-indigo-500/20"
                          >
                            세부 기준 OVR/POT 재계산
                          </button>
                        </div>
                      </label>
                    </div>

                    {/* OOTP 세부 편집 서브 탭 */}
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'batting', label: '타격 (현재/잠재)' },
                          { id: 'pitching', label: '투구 · 구종 · 구속' },
                          { id: 'defense', label: '수비 (내야·외야·포수)' },
                          { id: 'baserunning', label: '주루 (4항목)' },
                          { id: 'personality', label: '성향 (7항목)' },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setOotpEditTab(t.id)}
                          className={`px-2.5 py-1 rounded border font-bold text-[11px] ${
                            ootpEditTab === t.id
                              ? 'bg-orange-600 text-white border-orange-600'
                              : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    {/* OOTP 타격 세부 편집 */}
                    {ootpEditTab === 'batting' && (
                      ootp.batting ? (
                        <div className="space-y-3">
                          {(() => {
                            const contactPair = computeDerivedContactPair(ootp.batting!);
                            return (
                              <div className="px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-between text-[11px]">
                                <span className="font-bold text-indigo-700 dark:text-indigo-300">
                                  파생 컨택 (BABIP + 삼진 회피 자동 산출)
                                </span>
                                <span className="font-mono-stats font-extrabold text-indigo-700 dark:text-indigo-300">
                                  현재 {contactPair.cur} / 잠재 {contactPair.pot}
                                </span>
                              </div>
                            );
                          })()}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {(
                              [
                                ['babip', 'BABIP (인플레이 안타)'],
                                ['avoidK', '삼진 회피 (Avoid K)'],
                                ['gapPower', '갭 파워 (2·3루타)'],
                                ['hrPower', '홈런 파워'],
                                ['eye', '선구안 (Eye)'],
                                ['vsLHP', '좌완 상대 (vs LHP)'],
                                ['vsRHP', '우완 상대 (vs RHP)'],
                              ] as const
                            ).map(([key, label]) => {
                              const pair = ootp.batting![key];
                              return (
                                <div key={key} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                                  <div className="flex justify-between font-bold text-[11px]">
                                    <span>{label}</span>
                                    <span className="font-mono-stats">
                                      <span className="text-orange-600 dark:text-orange-400">{pair.cur}</span> /{' '}
                                      <span className="text-indigo-600 dark:text-indigo-400">{pair.pot}</span>
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <label className="flex items-center gap-1 text-[10px]">
                                      <span className="text-slate-500 w-7">현재</span>
                                      <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        value={pair.cur}
                                        onChange={(e) => {
                                          const v = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                                          updateOotp((prev) => ({
                                            ...prev,
                                            batting: prev.batting
                                              ? {
                                                  ...prev.batting,
                                                  [key]: { cur: v, pot: Math.max(v, prev.batting[key].pot) },
                                                }
                                              : null,
                                          }));
                                        }}
                                        className="w-full px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                                      />
                                    </label>
                                    <label className="flex items-center gap-1 text-[10px]">
                                      <span className="text-slate-500 w-7">잠재</span>
                                      <input
                                        type="number"
                                        min={pair.cur}
                                        max={100}
                                        value={pair.pot}
                                        onChange={(e) => {
                                          const raw = e.target.value;
                                          if (raw === '') {
                                            updateOotp((prev) => ({
                                              ...prev,
                                              batting: prev.batting
                                                ? { ...prev.batting, [key]: { ...prev.batting[key], pot: 0 } }
                                                : null,
                                            }));
                                            return;
                                          }
                                          const parsed = Number(raw);
                                          if (!Number.isFinite(parsed)) return;
                                          const v = Math.max(0, Math.min(100, Math.round(parsed)));
                                          updateOotp((prev) => ({
                                            ...prev,
                                            batting: prev.batting
                                              ? { ...prev.batting, [key]: { ...prev.batting[key], pot: v } }
                                              : null,
                                          }));
                                        }}
                                        onBlur={() => {
                                          updateOotp((prev) => ({
                                            ...prev,
                                            batting: prev.batting
                                              ? {
                                                  ...prev.batting,
                                                  [key]: {
                                                    ...prev.batting[key],
                                                    pot: Math.max(
                                                      prev.batting[key].cur,
                                                      Math.min(100, prev.batting[key].pot)
                                                    ),
                                                  },
                                                }
                                              : null,
                                          }));
                                        }}
                                        className="w-full px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                                      />
                                    </label>
                                  </div>
                                </div>
                              );
                            })}
                            {(
                              [
                                ['sacBunt', '희생번트'],
                                ['buntForHit', '기습번트'],
                              ] as const
                            ).map(([key, label]) => (
                              <label key={key} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                                <div className="flex justify-between font-bold text-[11px]">
                                  <span>{label}</span>
                                  <span className="font-mono-stats">{ootp.batting![key]}</span>
                                </div>
                                <input
                                  type="range"
                                  min={1}
                                  max={100}
                                  value={ootp.batting![key]}
                                  onChange={(e) => {
                                    const v = Number(e.target.value);
                                    updateOotp((prev) => ({
                                      ...prev,
                                      batting: prev.batting ? { ...prev.batting, [key]: v } : null,
                                    }));
                                  }}
                                  className="w-full accent-indigo-600"
                                />
                              </label>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 text-center text-slate-500 rounded-lg border border-dashed border-slate-300 dark:border-slate-700">
                          투수 선수입니다. [투구 · 구종 · 구속] 탭에서 투구 세부 능력치를 수정하세요.
                        </div>
                      )
                    )}

                    {/* OOTP 투구·구종·구속 세부 편집 */}
                    {ootpEditTab === 'pitching' && (
                      ootp.pitching ? (
                        <div className="space-y-3">
                          {(() => {
                            const fit = evaluatePitcherRoleFit(ootp.pitching!);
                            return (
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-[11px]">
                                <label className="space-y-0.5">
                                  <span className="text-slate-500 font-semibold">평균 구속 (km/h)</span>
                                  <input
                                    type="number"
                                    step="0.5"
                                    min={120}
                                    max={165}
                                    value={ootp.pitching!.avgVelocityKmh}
                                    onChange={(e) => {
                                      const v = Number(e.target.value) || 140;
                                      updateOotp((prev) => ({
                                        ...prev,
                                        pitching: prev.pitching
                                          ? { ...prev.pitching, avgVelocityKmh: v, maxVelocityKmh: Math.max(v + 2, prev.pitching.maxVelocityKmh) }
                                          : null,
                                      }));
                                    }}
                                    className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats"
                                  />
                                </label>
                                <label className="space-y-0.5">
                                  <span className="text-slate-500 font-semibold">최고 구속 (km/h)</span>
                                  <input
                                    type="number"
                                    step="0.5"
                                    min={125}
                                    max={170}
                                    value={ootp.pitching!.maxVelocityKmh}
                                    onChange={(e) => {
                                      const v = Number(e.target.value) || 145;
                                      updateOotp((prev) => ({
                                        ...prev,
                                        pitching: prev.pitching ? { ...prev.pitching, maxVelocityKmh: v } : null,
                                      }));
                                    }}
                                    className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats"
                                  />
                                </label>
                                <label className="space-y-0.5">
                                  <span className="text-slate-500 font-semibold">땅볼 유도율 (%)</span>
                                  <input
                                    type="number"
                                    min={20}
                                    max={80}
                                    value={ootp.pitching!.groundballRate}
                                    onChange={(e) => {
                                      const v = Number(e.target.value) || 48;
                                      updateOotp((prev) => ({
                                        ...prev,
                                        pitching: prev.pitching ? { ...prev.pitching, groundballRate: v } : null,
                                      }));
                                    }}
                                    className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats"
                                  />
                                </label>
                                <div className="space-y-0.5 font-mono-stats">
                                  <span className="text-slate-500 font-sans font-semibold">선발 / 불펜 적합도</span>
                                  <div className="py-1 font-extrabold text-indigo-600 dark:text-indigo-400">
                                    선발 {fit.starterFit} · 불펜 {fit.relieverFit}
                                  </div>
                                </div>
                              </div>
                            );
                          })()}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {(
                              [
                                ['stuff', '구위 (Stuff)'],
                                ['movement', '무브먼트 (Movement)'],
                                ['control', '제구력 (Control)'],
                                ['hrPrevent', '피홈런 억제'],
                                ['hitPrevent', '피안타 억제'],
                                ['vsLHB', '좌타자 상대 (vs LHB)'],
                                ['vsRHB', '우타자 상대 (vs RHB)'],
                              ] as const
                            ).map(([key, label]) => {
                              const pair = ootp.pitching![key];
                              return (
                                <div key={key} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                                  <div className="flex justify-between font-bold text-[11px]">
                                    <span>{label}</span>
                                    <span className="font-mono-stats">
                                      <span className="text-orange-600 dark:text-orange-400">{pair.cur}</span> /{' '}
                                      <span className="text-indigo-600 dark:text-indigo-400">{pair.pot}</span>
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2">
                                    <label className="flex items-center gap-1 text-[10px]">
                                      <span className="text-slate-500 w-7">현재</span>
                                      <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        value={pair.cur}
                                        onChange={(e) => {
                                          const v = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                                          updateOotp((prev) => ({
                                            ...prev,
                                            pitching: prev.pitching
                                              ? {
                                                  ...prev.pitching,
                                                  [key]: { cur: v, pot: Math.max(v, prev.pitching[key].pot) },
                                                }
                                              : null,
                                          }));
                                        }}
                                        className="w-full px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                                      />
                                    </label>
                                    <label className="flex items-center gap-1 text-[10px]">
                                      <span className="text-slate-500 w-7">잠재</span>
                                      <input
                                        type="number"
                                        min={pair.cur}
                                        max={100}
                                        value={pair.pot}
                                        onChange={(e) => {
                                          const raw = e.target.value;
                                          if (raw === '') {
                                            updateOotp((prev) => ({
                                              ...prev,
                                              pitching: prev.pitching
                                                ? { ...prev.pitching, [key]: { ...prev.pitching[key], pot: 0 } }
                                                : null,
                                            }));
                                            return;
                                          }
                                          const parsed = Number(raw);
                                          if (!Number.isFinite(parsed)) return;
                                          const v = Math.max(0, Math.min(100, Math.round(parsed)));
                                          updateOotp((prev) => ({
                                            ...prev,
                                            pitching: prev.pitching
                                              ? { ...prev.pitching, [key]: { ...prev.pitching[key], pot: v } }
                                              : null,
                                          }));
                                        }}
                                        onBlur={() => {
                                          updateOotp((prev) => ({
                                            ...prev,
                                            pitching: prev.pitching
                                              ? {
                                                  ...prev.pitching,
                                                  [key]: {
                                                    ...prev.pitching[key],
                                                    pot: Math.max(
                                                      prev.pitching[key].cur,
                                                      Math.min(100, prev.pitching[key].pot)
                                                    ),
                                                  },
                                                }
                                              : null,
                                          }));
                                        }}
                                        className="w-full px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                                      />
                                    </label>
                                  </div>
                                </div>
                              );
                            })}
                            {(
                              [
                                ['stamina', '체력 (Stamina)'],
                                ['holdRunner', '주자 견제 (Hold)'],
                              ] as const
                            ).map(([key, label]) => (
                              <label key={key} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                                <div className="flex justify-between font-bold text-[11px]">
                                  <span>{label}</span>
                                  <span className="font-mono-stats">{ootp.pitching![key]}</span>
                                </div>
                                <input
                                  type="range"
                                  min={1}
                                  max={100}
                                  value={ootp.pitching![key]}
                                  onChange={(e) => {
                                    const v = Number(e.target.value);
                                    updateOotp((prev) => ({
                                      ...prev,
                                      pitching: prev.pitching ? { ...prev.pitching, [key]: v } : null,
                                    }));
                                  }}
                                  className="w-full accent-indigo-600"
                                />
                              </label>
                            ))}
                          </div>

                          {/* 구종별 현재/잠재/구사율 편집 */}
                          <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                            <div className="font-bold text-[11px]">구사 구종별 능력치 (현재 / 잠재 / 구사율%)</div>
                            <div className="space-y-1.5">
                              {ootp.pitching!.pitches.map((pt, idx) => (
                                <div key={`${pt.name}-${idx}`} className="grid grid-cols-12 gap-1.5 items-center text-[11px]">
                                  <span className="col-span-3 font-bold truncate flex items-center gap-1">
                                    <button
                                      type="button"
                                      title="구종 삭제"
                                      disabled={ootp.pitching!.pitches.length <= 1}
                                      onClick={() =>
                                        updateOotp((prev) => {
                                          if (!prev.pitching || prev.pitching.pitches.length <= 1) return prev;
                                          return { ...prev, pitching: { ...prev.pitching, pitches: prev.pitching.pitches.filter((_, i) => i !== idx) } };
                                        })
                                      }
                                      className="px-1 rounded text-rose-500 hover:bg-rose-500/10 disabled:opacity-30 cursor-pointer"
                                    >
                                      ✕
                                    </button>
                                    {pt.name}
                                  </span>
                                  <label className="col-span-3 flex items-center gap-1">
                                    <span className="text-[10px] text-slate-400">현</span>
                                    <input
                                      type="number"
                                      min={1}
                                      max={100}
                                      value={pt.cur}
                                      onChange={(e) => {
                                        const v = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                                        updateOotp((prev) => {
                                          if (!prev.pitching) return prev;
                                          const nextPitches = prev.pitching.pitches.map((item, i) =>
                                            i === idx ? { ...item, cur: v, pot: Math.max(v, item.pot) } : item
                                          );
                                          return { ...prev, pitching: { ...prev.pitching, pitches: nextPitches } };
                                        });
                                      }}
                                      className="w-full px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                                    />
                                  </label>
                                  <label className="col-span-3 flex items-center gap-1">
                                    <span className="text-[10px] text-slate-400">잠</span>
                                    <input
                                      type="number"
                                      min={pt.cur}
                                      max={100}
                                      value={pt.pot}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        const parsed = raw === '' ? 0 : Number(raw);
                                        if (!Number.isFinite(parsed)) return;
                                        const v = Math.max(0, Math.min(100, Math.round(parsed)));
                                        updateOotp((prev) => {
                                          if (!prev.pitching) return prev;
                                          const nextPitches = prev.pitching.pitches.map((item, i) =>
                                            i === idx ? { ...item, pot: v } : item
                                          );
                                          return { ...prev, pitching: { ...prev.pitching, pitches: nextPitches } };
                                        });
                                      }}
                                      onBlur={() => {
                                        updateOotp((prev) => {
                                          if (!prev.pitching) return prev;
                                          const nextPitches = prev.pitching.pitches.map((item, i) =>
                                            i === idx
                                              ? { ...item, pot: Math.max(item.cur, Math.min(100, item.pot)) }
                                              : item
                                          );
                                          return { ...prev, pitching: { ...prev.pitching, pitches: nextPitches } };
                                        });
                                      }}
                                      className="w-full px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                                    />
                                  </label>
                                  <label className="col-span-3 flex items-center gap-1">
                                    <span className="text-[10px] text-slate-400">%</span>
                                    <input
                                      type="number"
                                      min={1}
                                      max={100}
                                      value={pt.usagePct}
                                      onChange={(e) => {
                                        const v = Math.max(1, Math.min(100, Number(e.target.value) || 5));
                                        updateOotp((prev) => {
                                          if (!prev.pitching) return prev;
                                          const nextPitches = prev.pitching.pitches.map((item, i) =>
                                            i === idx ? { ...item, usagePct: v } : item
                                          );
                                          return { ...prev, pitching: { ...prev.pitching, pitches: nextPitches } };
                                        });
                                      }}
                                      className="w-full px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                                    />
                                  </label>
                                </div>
                              ))}
                            </div>
                            {(() => {
                              const ALL_PITCH_TYPES: PitchTypeName[] = ['포심', '투심', '커터', '슬라이더', '스위퍼', '커브', '체인지업', '포크볼', '스플리터', '싱커', '너클커브', '서클체인지업', '슬러브', '너클볼'];
                              const owned = new Set(ootp.pitching!.pitches.map((x) => x.name));
                              const addable = ALL_PITCH_TYPES.filter((n) => !owned.has(n));
                              if (addable.length === 0) return null;
                              return (
                                <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                                  <span className="text-[10px] text-slate-400 font-bold">구종 추가</span>
                                  {addable.map((n) => (
                                    <button
                                      key={n}
                                      type="button"
                                      onClick={() =>
                                        updateOotp((prev) => {
                                          if (!prev.pitching || prev.pitching.pitches.some((x) => x.name === n)) return prev;
                                          return {
                                            ...prev,
                                            pitching: {
                                              ...prev.pitching,
                                              pitches: [...prev.pitching.pitches, { name: n, cur: 45, pot: 60, usagePct: 8, source: 'estimated' as const }],
                                            },
                                          };
                                        })
                                      }
                                      className="px-1.5 py-0.5 rounded border border-indigo-400/40 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/10 text-[10px] font-bold cursor-pointer"
                                    >
                                      + {n}
                                    </button>
                                  ))}
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 text-center text-slate-500 rounded-lg border border-dashed border-slate-300 dark:border-slate-700">
                          야수 선수입니다. [타격 (현재/잠재)] 탭에서 타격 세부 능력치를 수정하세요.
                        </div>
                      )
                    )}

                    {/* OOTP 수비 세부 편집 */}
                    {ootpEditTab === 'defense' && (
                      <div className="px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-indigo-700 dark:text-indigo-300">수비 총능력치 (포지션별 자동 산출)</span>
                        <span className="font-mono-stats font-extrabold text-indigo-700 dark:text-indigo-300">
                          {(playerDraft.role === '투수'
                            ? []
                            : [playerDraft.position, ...playerDraft.secondaryPositions.filter((s) => s !== playerDraft.position)]
                          )
                            .filter((pos) => pos !== 'DH')
                            .map((pos) => `${pos} ${computeOotpDefenseForPosition(ootp.defense, pos, playerDraft.positionProficiency[pos])}`)
                            .join(' · ') || '수비 포지션 없음'}
                        </span>
                      </div>
                    )}
                    {ootpEditTab === 'defense' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {(
                          [
                            ['infieldRange', '내야 범위'],
                            ['infieldError', '내야 실책방지'],
                            ['infieldArm', '내야 송구'],
                            ['turnDP', '병살 처리'],
                            ['outfieldRange', '외야 범위'],
                            ['outfieldError', '외야 실책방지'],
                            ['outfieldArm', '외야 송구'],
                            ['catcherBlocking', '포수 블로킹'],
                            ['catcherFraming', '포수 프레이밍'],
                            ['catcherArm', '포수 송구'],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                            <div className="flex justify-between font-bold text-[11px]">
                              <span>{label}</span>
                              <span className="font-mono-stats">{ootp.defense[key]}</span>
                            </div>
                            <input
                              type="range"
                              min={1}
                              max={100}
                              value={ootp.defense[key]}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                updateOotp((prev) => ({
                                  ...prev,
                                  defense: { ...prev.defense, [key]: v },
                                }));
                              }}
                              className="w-full accent-emerald-600"
                            />
                          </label>
                        ))}
                      </div>
                    )}

                    {/* OOTP 주루 세부 편집 */}
                    {ootpEditTab === 'baserunning' && (
                      <div className="px-3 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-between text-[11px]">
                        <span className="font-bold text-indigo-700 dark:text-indigo-300">주루 총능력치 (자동 산출)</span>
                        <span className="font-mono-stats font-extrabold text-indigo-700 dark:text-indigo-300">
                          {computeOotpBaserunningOverall(ootp.baserunning)}
                        </span>
                      </div>
                    )}
                    {ootpEditTab === 'baserunning' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {(
                          [
                            ['speed', '주력 (Speed)'],
                            ['stealTendency', '도루 시도 성향'],
                            ['stealAbility', '도루 능력 (성공률)'],
                            ['baserunning', '주루 판단력'],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                            <div className="flex justify-between font-bold text-[11px]">
                              <span>{label}</span>
                              <span className="font-mono-stats">{ootp.baserunning[key]}</span>
                            </div>
                            <input
                              type="range"
                              min={1}
                              max={100}
                              value={ootp.baserunning[key]}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                setPlayerDraft({
                                  ...playerDraft,
                                  ...(key === 'speed' ? { speedProxy: Math.max(1, Math.min(100, v)) } : {}),
                                  ootpRatings: {
                                    ...ootp,
                                    baserunning: { ...ootp.baserunning, [key]: v },
                                  },
                                });
                              }}
                              className="w-full accent-sky-600"
                            />
                          </label>
                        ))}
                      </div>
                    )}

                    {/* OOTP 성향 세부 편집 */}
                    {ootpEditTab === 'personality' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {(
                          [
                            ['professionalism', '프로의식'],
                            ['workEthic', '훈련 태도'],
                            ['loyalty', '충성심'],
                            ['greed', '금전 선호도'],
                            ['leadership', '리더십'],
                            ['adaptability', '적응력'],
                            ['durability', '내구성'],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1">
                            <div className="flex justify-between font-bold text-[11px]">
                              <span>{label}</span>
                              <span className="font-mono-stats">{ootp.personality[key]}</span>
                            </div>
                            <input
                              type="range"
                              min={1}
                              max={100}
                              value={ootp.personality[key]}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                updateOotp((prev) => ({
                                  ...prev,
                                  personality: { ...prev.personality, [key]: v },
                                }));
                              }}
                              className="w-full accent-amber-600"
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                  );
                })()}

                {/* Section 3: Positions, Proficiencies & Pitcher Role */}
                {playerEditSection === 'position' && (
                  <div className="space-y-4 text-xs">
                    {playerDraft.role === '투수' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1">
                          <span className="font-bold">투수 주 포지션</span>
                          <select
                            value={playerDraft.position}
                            onChange={(e) => {
                              const pos = e.target.value as Position;
                              setPlayerDraft({
                                ...playerDraft,
                                position: pos,
                                pitchRole: pos === 'SP' ? '선발' : pos === 'CL' ? '마무리' : playerDraft.pitchRole === '선발' ? '필승조' : playerDraft.pitchRole,
                              });
                            }}
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
                          >
                            {PITCHER_POSITIONS.map((pos) => (
                              <option key={pos} value={pos}>
                                {pos === 'SP' ? 'SP (선발투수)' : pos === 'CL' ? 'CL (마무리투수)' : 'RP (불펜투수)'}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="font-bold">투수 세부 보직</span>
                          <select
                            value={playerDraft.pitchRole}
                            onChange={(e) => {
                              const pr = e.target.value as NonNullable<Player['pitchRole']>;
                              setPlayerDraft({
                                ...playerDraft,
                                pitchRole: pr,
                                position: pr === '선발' ? 'SP' : pr === '마무리' ? 'CL' : 'RP',
                              });
                            }}
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
                          >
                            {ALL_PITCH_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <label className="space-y-1">
                            <span className="font-bold">주 포지션</span>
                            <select
                              value={playerDraft.position}
                              onChange={(e) => {
                                const nextPos = e.target.value as Position;
                                setPlayerDraft({
                                  ...playerDraft,
                                  position: nextPos,
                                  secondaryPositions: playerDraft.secondaryPositions.filter((s) => s !== nextPos),
                                  positionProficiency: {
                                    ...playerDraft.positionProficiency,
                                    [nextPos]: Math.max(85, playerDraft.positionProficiency[nextPos] ?? 90),
                                  },
                                });
                              }}
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
                            >
                              {ALL_HITTER_LINEUP_POSITIONS.map((pos) => (
                                <option key={pos} value={pos}>
                                  {pos === 'DH' ? 'DH (지명타자)' : pos}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div className="space-y-1">
                            <span className="font-bold">보조 포지션 (복수 선택 가능)</span>
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {ALL_FIELD_POSITIONS.filter((p) => p !== playerDraft.position).map((pos) => {
                                const active = playerDraft.secondaryPositions.includes(pos);
                                return (
                                  <button
                                    key={pos}
                                    type="button"
                                    onClick={() => {
                                      const nextSec = active
                                        ? playerDraft.secondaryPositions.filter((s) => s !== pos)
                                        : [...playerDraft.secondaryPositions, pos];
                                      const nextProf = { ...playerDraft.positionProficiency };
                                      if (!active && (nextProf[pos] ?? 0) < 68) {
                                        nextProf[pos] = 72;
                                      }
                                      setPlayerDraft({
                                        ...playerDraft,
                                        secondaryPositions: nextSec,
                                        positionProficiency: nextProf,
                                      });
                                    }}
                                    className={`px-2.5 py-1 rounded-md border font-mono-stats font-bold ${
                                      active
                                        ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                        : 'border-slate-200 dark:border-slate-700 text-slate-500'
                                    }`}
                                  >
                                    {pos}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="font-bold text-slate-700 dark:text-slate-200">
                            포지션별 수비 숙련도 (0 ~ 100)
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                            {ALL_HITTER_LINEUP_POSITIONS.map((pos) => {
                              const val = Math.round(playerDraft.positionProficiency[pos] ?? (pos === playerDraft.position ? 90 : 35));
                              return (
                                <label
                                  key={pos}
                                  className={`p-2 rounded-lg border space-y-1 ${
                                    pos === playerDraft.position
                                      ? 'team-accent-border team-accent-soft'
                                      : 'border-slate-200 dark:border-slate-800'
                                  }`}
                                >
                                  <div className="flex justify-between font-mono-stats font-bold">
                                    <span>{pos}</span>
                                    <span>{val}</span>
                                  </div>
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={val}
                                    onChange={(e) =>
                                      setPlayerDraft({
                                        ...playerDraft,
                                        positionProficiency: {
                                          ...playerDraft.positionProficiency,
                                          [pos]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                                        },
                                      })
                                    }
                                    className="w-full px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* Section 4: Team, Military, Contract, FA, Injury, Morale, Trait */}
                {playerEditSection === 'contract' && (
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      <label className="space-y-1">
                        <span className="font-bold">소속 구단</span>
                        <select
                          value={playerDraft.teamId}
                          onChange={(e) => setPlayerDraft({ ...playerDraft, teamId: e.target.value as TeamId })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
                        >
                          {editorTeamIds.map((tid) => (
                            <option key={tid} value={tid}>
                              {KBO_TEAMS[tid].name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold">
                          로스터 등급
                          {playerDraft.category === '국내' && isMilitaryServing(playerDraft.militaryStatus) && (
                            <span className="ml-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                              (군 복무 중 대기 고정)
                            </span>
                          )}
                        </span>
                        <select
                          value={playerDraft.rosterTier}
                          disabled={playerDraft.category === '국내' && isMilitaryServing(playerDraft.militaryStatus)}
                          onChange={(e) => setPlayerDraft({ ...playerDraft, rosterTier: e.target.value as RosterTier })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold disabled:opacity-50"
                        >
                          {ALL_ROSTER_TIERS.map((tier) => (
                            <option key={tier} value={tier}>
                              {tier}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold">병역 상태 (FA 보상 자동연동)</span>
                        <select
                          value={playerDraft.militaryStatus}
                          disabled={playerDraft.category !== '국내'}
                          onChange={(e) => {
                            const ms = e.target.value as MilitaryStatus;
                            setPlayerDraft({
                              ...playerDraft,
                              militaryStatus: ms,
                              rosterTier: isMilitaryServing(ms) ? '대기' : playerDraft.rosterTier === '대기' ? '2군' : playerDraft.rosterTier,
                            });
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold disabled:opacity-50"
                        >
                          {ALL_MILITARY_STATUSES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </label>

                      {isMilitaryServing(playerDraft.militaryStatus) && (
                        <label className="space-y-1">
                          <span className="font-bold">복무 형태</span>
                          <select
                            value={playerDraft.militaryServiceBranch ?? '상무'}
                            onChange={(e) =>
                              setPlayerDraft({ ...playerDraft, militaryServiceBranch: e.target.value as '상무' | '현역' })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
                          >
                            <option value="상무">상무 (퓨처스리그 출전·성장)</option>
                            <option value="현역">현역 (경기 출전 없음)</option>
                          </select>
                        </label>
                      )}
                      {isMilitaryServing(playerDraft.militaryStatus) && (
                        <label className="space-y-1">
                          <span className="font-bold">전역 예정일 (YYYY-MM-DD)</span>
                          <input
                            type="text"
                            value={playerDraft.militaryDischargeDate}
                            onChange={(e) =>
                              setPlayerDraft({ ...playerDraft, militaryDischargeDate: e.target.value })
                            }
                            placeholder="예: 2027-10-26"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                          />
                        </label>
                      )}

                      {(() => {
                        const isUsdContract = playerDraft.category !== '국내';
                        return (
                          <>
                            <label className="space-y-1">
                              <span className="font-bold">
                                {isUsdContract ? '연봉 (USD)' : '연봉 (억 원)'}
                              </span>
                              <input
                                type="number"
                                step={isUsdContract ? '10000' : '0.05'}
                                min={0}
                                max={isUsdContract ? 50000000 : 100}
                                value={playerDraft.annualSalary}
                                onChange={(e) =>
                                  setPlayerDraft({
                                    ...playerDraft,
                                    annualSalary: Number(e.target.value),
                                  })
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="font-bold">
                                {isUsdContract ? '계약금 (USD)' : '계약금 (억 원)'}
                              </span>
                              <input
                                type="number"
                                step={isUsdContract ? '10000' : '0.5'}
                                min={0}
                                max={isUsdContract ? 50000000 : 150}
                                value={playerDraft.signingBonus}
                                onChange={(e) =>
                                  setPlayerDraft({
                                    ...playerDraft,
                                    signingBonus: Number(e.target.value),
                                  })
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                              />
                            </label>
                            {!isUsdContract && (
                              <label className="space-y-1">
                                <span className="font-bold">옵션 총액 (억 원)</span>
                                <input
                                  type="number"
                                  step="0.5"
                                  min={0}
                                  max={150}
                                  value={playerDraft.incentiveTotalBillion}
                                  onChange={(e) =>
                                    setPlayerDraft({
                                      ...playerDraft,
                                      incentiveTotalBillion: Number(e.target.value),
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                                />
                              </label>
                            )}
                            {(() => {
                              const editingPendingExt =
                                activeCareer.players[playerDraft.id]?.contract.pendingExtension;
                              if (!editingPendingExt) return null;
                              return (
                                <div className="sm:col-span-2 lg:col-span-3 rounded-lg border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <span className="font-bold text-indigo-700 dark:text-indigo-300">
                                    예약 비FA 다년계약: {editingPendingExt.startSeason}~
                                    {editingPendingExt.endSeason}시즌 ({editingPendingExt.years}년 총액{' '}
                                    {editingPendingExt.totalValue.toFixed(1)}억 · 연봉{' '}
                                    {editingPendingExt.annualSalary.toFixed(1)}억)
                                  </span>
                                  <label className="inline-flex items-center gap-1.5 font-bold text-rose-600 dark:text-rose-400 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={playerDraft.clearPendingExtension}
                                      onChange={(e) =>
                                        setPlayerDraft({
                                          ...playerDraft,
                                          clearPendingExtension: e.target.checked,
                                        })
                                      }
                                    />
                                    <span>예약 계약 해제</span>
                                  </label>
                                </div>
                              );
                            })()}
                          </>
                        );
                      })()}
                      <label className="space-y-1">
                        <span className="font-bold">계약 기간 / 잔여 기간 (년)</span>
                        <div className="flex gap-1.5">
                          <input
                            type="number"
                            min={1}
                            max={15}
                            value={playerDraft.years}
                            onChange={(e) => {
                              const yrs = Number(e.target.value);
                              setPlayerDraft({
                                ...playerDraft,
                                years: yrs,
                                yearsRemaining: Math.min(yrs, playerDraft.yearsRemaining),
                              });
                            }}
                            className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                            title="총 계약 연수"
                          />
                          <input
                            type="number"
                            min={0}
                            max={playerDraft.years}
                            value={playerDraft.yearsRemaining}
                            onChange={(e) =>
                              setPlayerDraft({ ...playerDraft, yearsRemaining: Number(e.target.value) })
                            }
                            className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                            title="잔여 연수"
                          />
                        </div>
                      </label>

                      <label className="space-y-1">
                        <span className="font-bold">FA 자격 & 등급</span>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={playerDraft.isFAEligible}
                              onChange={(e) =>
                                setPlayerDraft({ ...playerDraft, isFAEligible: e.target.checked })
                              }
                              className="accent-orange-600"
                            />
                            <span>FA 자격</span>
                          </label>
                          <select
                            value={playerDraft.faGrade}
                            onChange={(e) =>
                              setPlayerDraft({
                                ...playerDraft,
                                faGrade: e.target.value as 'A' | 'B' | 'C' | '',
                              })
                            }
                            className="flex-1 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            <option value="">등급 자동</option>
                            <option value="A">A등급</option>
                            <option value="B">B등급</option>
                            <option value="C">C등급</option>
                          </select>
                        </div>
                      </label>

                      <label className="space-y-1">
                        <span className="font-bold">선수 특성</span>
                        <select
                          value={playerDraft.hiddenTrait}
                          onChange={(e) =>
                            setPlayerDraft({
                              ...playerDraft,
                              hiddenTrait: e.target.value as PlayerEditorDraft['hiddenTrait'],
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="">특성 없음</option>
                          {(playerDraft.role === '투수'
                            ? PITCHER_EDITOR_HIDDEN_TRAITS
                            : BATTER_EDITOR_HIDDEN_TRAITS
                          ).map((tr) => (
                            <option key={tr} value={tr}>
                              {tr}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    {/* Condition / Fatigue / Morale / Dissatisfaction / Injury */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <label className="space-y-1">
                        <span className="font-bold">피로도 (0~100)</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={playerDraft.fatigue}
                          onChange={(e) => setPlayerDraft({ ...playerDraft, fatigue: Number(e.target.value) })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold">컨디션 (-5~+5)</span>
                        <input
                          type="number"
                          min={-5}
                          max={5}
                          value={playerDraft.form}
                          onChange={(e) => setPlayerDraft({ ...playerDraft, form: Number(e.target.value) })}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold">사기</span>
                        <select
                          value={playerDraft.morale}
                          onChange={(e) =>
                            setPlayerDraft({ ...playerDraft, morale: e.target.value as Player['morale'] })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          {ALL_MORALE_STATES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-bold">불만도 (0~100)</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={playerDraft.dissatisfaction}
                          onChange={(e) =>
                            setPlayerDraft({ ...playerDraft, dissatisfaction: Number(e.target.value) })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                        />
                      </label>
                    </div>

                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5">
                      <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={playerDraft.hasInjury}
                          onChange={(e) => setPlayerDraft({ ...playerDraft, hasInjury: e.target.checked })}
                          className="accent-rose-600"
                        />
                        <span>부상 상태 적용 (체크 해제 시 즉시 완치)</span>
                      </label>
                      {playerDraft.hasInjury && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={playerDraft.injuryDescription}
                            onChange={(e) =>
                              setPlayerDraft({ ...playerDraft, injuryDescription: e.target.value })
                            }
                            placeholder="부상 부위/명칭"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                          <select
                            value={playerDraft.injurySeverity}
                            onChange={(e) =>
                              setPlayerDraft({
                                ...playerDraft,
                                injurySeverity: e.target.value as '경미' | '보통' | '장기',
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            <option value="경미">경미</option>
                            <option value="보통">보통</option>
                            <option value="장기">장기</option>
                          </select>
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={playerDraft.injuryDaysRemaining}
                            onChange={(e) =>
                              setPlayerDraft({ ...playerDraft, injuryDaysRemaining: Number(e.target.value) })
                            }
                            placeholder="잔여 일수"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                          />
                        </div>
                      )}
                    </div>

                    {/* Extended Attributes: Two-Way / Growth Curve / Service Years / Foreign Adaptation */}
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-3">
                      <div className="font-black text-slate-700 dark:text-slate-200">
                        심화 속성 (투타겸업 · 성장 곡선 · 서비스 연수 · 외국인 적응도)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        <div className="space-y-1">
                          <span className="font-bold block">투타겸업 (이도류)</span>
                          <div className="flex items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(playerDraft.isTwoWay)}
                                onChange={(e) =>
                                  setPlayerDraft({
                                    ...playerDraft,
                                    isTwoWay: e.target.checked,
                                    twoWaySecondaryPosition: e.target.checked
                                      ? playerDraft.twoWaySecondaryPosition || 'DH'
                                      : '',
                                  })
                                }
                                className="accent-indigo-600"
                              />
                              <span>이도류 활성</span>
                            </label>
                            {playerDraft.isTwoWay && (
                              <select
                                value={playerDraft.twoWaySecondaryPosition || 'DH'}
                                onChange={(e) =>
                                  setPlayerDraft({
                                    ...playerDraft,
                                    twoWaySecondaryPosition: e.target.value as Position,
                                  })
                                }
                                className="flex-1 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              >
                                {ALL_HITTER_LINEUP_POSITIONS.map((pos) => (
                                  <option key={pos} value={pos}>
                                    겸업 {pos}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        </div>

                        <label className="space-y-1">
                          <span className="font-bold">성장 곡선 프로필</span>
                          <select
                            value={playerDraft.growthCurveProfile ?? ''}
                            onChange={(e) =>
                              setPlayerDraft({
                                ...playerDraft,
                                growthCurveProfile: e.target.value as PlayerEditorDraft['growthCurveProfile'],
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            <option value="">자동 (기본)</option>
                            <option value="조숙형">조숙형 (초반 급성장)</option>
                            <option value="표준">표준</option>
                            <option value="대기만성">대기만성 (후반 전성기)</option>
                            <option value="철강왕">철강왕 (에이징 완만)</option>
                          </select>
                        </label>

                        <div className="grid grid-cols-2 gap-2">
                          <label className="space-y-1">
                            <span className="font-bold">1군 서비스 연수</span>
                            <input
                              type="number"
                              min={0}
                              max={25}
                              value={playerDraft.serviceYears ?? 0}
                              onChange={(e) =>
                                setPlayerDraft({ ...playerDraft, serviceYears: Number(e.target.value) })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="font-bold">현 구단 시즌</span>
                            <input
                              type="number"
                              min={0}
                              max={25}
                              value={playerDraft.clubTenureSeasons ?? 0}
                              onChange={(e) =>
                                setPlayerDraft({ ...playerDraft, clubTenureSeasons: Number(e.target.value) })
                              }
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                            />
                          </label>
                        </div>

                        {playerDraft.category !== '국내' && (
                          <>
                            <label className="space-y-1">
                              <span className="font-bold">KBO 적응도 (0~100)</span>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={playerDraft.kboAdaptation ?? 65}
                                onChange={(e) =>
                                  setPlayerDraft({ ...playerDraft, kboAdaptation: Number(e.target.value) })
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="font-bold">외국인 적응 성향</span>
                              <select
                                value={playerDraft.foreignAdaptationProfile ?? ''}
                                onChange={(e) =>
                                  setPlayerDraft({
                                    ...playerDraft,
                                    foreignAdaptationProfile: e.target
                                      .value as PlayerEditorDraft['foreignAdaptationProfile'],
                                  })
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                              >
                                <option value="">자동 (기본)</option>
                                <option value="빠른적응">빠른적응</option>
                                <option value="표준">표준</option>
                                <option value="적응난항">적응난항</option>
                              </select>
                            </label>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Section 5 (INGAME): Current Season 1군 Stats Editor */}
                {playerEditSection === 'stats' && mode === 'INGAME' && (
                  <div className="space-y-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 team-accent-text" />
                        <div>
                          <div className="font-black text-sm">
                            {activeCareer.season}시즌 1군 성적 직접 수정
                          </div>
                          <div className="text-[11px] text-slate-500">
                            누적 스탯을 즉시 수정하고 기록실·타이틀 레이스에 반영합니다. (직전 취소 지원)
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleSaveSeasonStats}
                        className="px-3.5 py-1.5 rounded-lg team-accent-btn font-black inline-flex items-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>시즌 성적 즉시 반영</span>
                      </button>
                    </div>

                    {playerDraft.role === '타자' && seasonBatterDraft ? (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {(
                          [
                            ['G', '경기 (G)'],
                            ['PA', '타석 (PA)'],
                            ['AB', '타수 (AB)'],
                            ['H', '안타 (H)'],
                            ['B2', '2루타 (2B)'],
                            ['B3', '3루타 (3B)'],
                            ['HR', '홈런 (HR)'],
                            ['RBI', '타점 (RBI)'],
                            ['R', '득점 (R)'],
                            ['SB', '도루 (SB)'],
                            ['BB', '볼넷 (BB)'],
                            ['SO', '삼진 (SO)'],
                          ] as const
                        ).map(([k, label]) => (
                          <label key={k} className="space-y-1">
                            <span className="font-bold">{label}</span>
                            <input
                              type="number"
                              min={0}
                              value={seasonBatterDraft[k]}
                              onChange={(e) =>
                                setSeasonBatterDraft({
                                  ...seasonBatterDraft,
                                  [k]: Math.max(0, Number(e.target.value)),
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                            />
                          </label>
                        ))}
                      </div>
                    ) : playerDraft.role === '투수' && seasonPitcherDraft ? (
                      <div className="space-y-2">
                        <div className="text-[11px] text-slate-500">
                          투구 이닝은 아웃카운트 기준입니다 (예: 1이닝 = 3아웃, 100이닝 = 300아웃, 현재{' '}
                          <strong className="font-mono-stats">
                            {Math.floor(seasonPitcherDraft.outs / 3)}.{seasonPitcherDraft.outs % 3} IP
                          </strong>
                          ).
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {(
                            [
                              ['G', '등판 (G)'],
                              ['GS', '선발 (GS)'],
                              ['W', '승 (W)'],
                              ['L', '패 (L)'],
                              ['SV', '세이브 (SV)'],
                              ['HLD', '홀드 (HLD)'],
                              ['outs', '아웃카운트 (IP×3)'],
                              ['H', '피안타 (H)'],
                              ['BB', '볼넷 (BB)'],
                              ['SO', '탈삼진 (SO)'],
                              ['ER', '자책점 (ER)'],
                              ['HR', '피홈런 (HR)'],
                            ] as const
                          ).map(([k, label]) => (
                            <label key={k} className="space-y-1">
                              <span className="font-bold">{label}</span>
                              <input
                                type="number"
                                min={0}
                                value={seasonPitcherDraft[k]}
                                onChange={(e) =>
                                  setSeasonPitcherDraft({
                                    ...seasonPitcherDraft,
                                    [k]: Math.max(0, Number(e.target.value)),
                                  })
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                              />
                            </label>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}
              </>
            ) : overseasDraft ? (
              <div className="space-y-4 text-xs">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2.5">
                    <Globe2 className="w-6 h-6 text-sky-500" />
                    <div>
                      <div className="text-base font-black">{overseasDraft.name} (해외 진출 선수)</div>
                      <div className="text-[11px] text-slate-500">
                        {overseasDraft.league} · {overseasDraft.clubName}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleReviewOverseasSave}
                    className="px-3.5 py-1.5 rounded-lg team-accent-btn text-xs font-black inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>변경 전후 비교 · 저장</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="font-bold">이름</span>
                    <input
                      type="text"
                      value={overseasDraft.name}
                      onChange={(e) => setOverseasDraft({ ...overseasDraft, name: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">해외 리그</span>
                    <select
                      value={overseasDraft.league}
                      onChange={(e) =>
                        setOverseasDraft({ ...overseasDraft, league: e.target.value as OverseasPlayerRecord['league'] })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {ALL_OVERSEAS_LEAGUES.map((lg) => (
                        <option key={lg} value={lg}>
                          {lg}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">해외 소속 구단</span>
                    <input
                      type="text"
                      value={overseasDraft.clubName}
                      onChange={(e) => setOverseasDraft({ ...overseasDraft, clubName: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">오버롤 (OVR)</span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={overseasDraft.ability}
                      onChange={(e) =>
                        setOverseasDraft({
                          ...overseasDraft,
                          ability: Number(e.target.value),
                          potential: Math.max(Number(e.target.value), overseasDraft.potential),
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">포텐셜 (POT)</span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={overseasDraft.potential}
                      onChange={(e) => setOverseasDraft({ ...overseasDraft, potential: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                    />
                  </label>
                  <div className="space-y-1 sm:col-span-2">
                    <span className="font-bold">프로필 사진 (이미지 주소 또는 파일)</span>
                    <div className="flex items-center gap-2">
                      {overseasDraft.photoUrl ? (
                        <img src={overseasDraft.photoUrl} alt="" className="w-10 h-12 object-contain rounded border border-slate-300 dark:border-slate-700" />
                      ) : (
                        <div className="w-10 h-12 rounded border border-dashed border-slate-300 dark:border-slate-700 text-[9px] text-slate-400 flex items-center justify-center">기본</div>
                      )}
                      <input
                        type="text"
                        value={overseasDraft.photoUrl?.startsWith('data:') ? '(업로드한 이미지)' : overseasDraft.photoUrl ?? ''}
                        placeholder="https://... 또는 오른쪽에서 파일 선택"
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === '(업로드한 이미지)') return;
                          setOverseasDraft({ ...overseasDraft, photoUrl: v });
                        }}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <label className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold cursor-pointer whitespace-nowrap">
                        파일
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            try {
                              const dataUrl = await processUploadedImageFile(file, { maxWidth: 320, maxHeight: 400 });
                              setOverseasDraft((prev) => (prev ? { ...prev, photoUrl: dataUrl } : prev));
                            } catch (err) {
                              notify(err instanceof Error ? err.message : '이미지 처리 오류', 'error');
                            }
                          }}
                        />
                      </label>
                      {overseasDraft.photoUrl && (
                        <button
                          type="button"
                          onClick={() => setOverseasDraft({ ...overseasDraft, photoUrl: '' })}
                          className="px-2 py-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 font-bold cursor-pointer"
                        >
                          제거
                        </button>
                      )}
                    </div>
                  </div>                  <label className="space-y-1">
                    <span className="font-bold">생년월일 (YYYY-MM-DD)</span>
                    <input
                      type="text"
                      value={overseasDraft.birthDate}
                      placeholder="예: 1998-08-20"
                      onChange={(e) => {
                        const v = e.target.value;
                        const y = /^\d{4}-\d{2}-\d{2}$/.test(v) ? Number(v.slice(0, 4)) : null;
                        setOverseasDraft({
                          ...overseasDraft,
                          birthDate: v,
                          age: y ? Math.max(17, (activeCareer.season || 2027) - y) : overseasDraft.age,
                        });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">포지션</span>
                    <select
                      value={overseasDraft.position}
                      onChange={(e) => {
                        const pos = e.target.value as Position;
                        const isPitcherPos = pos === 'SP' || pos === 'RP' || pos === 'CL';
                        setOverseasDraft({ ...overseasDraft, position: pos, role: isPitcherPos ? '투수' : '타자' });
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {(['SP', 'RP', 'CL', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'] as Position[]).map((pos) => (
                        <option key={pos} value={pos}>
                          {pos}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">연봉 (천 달러)</span>
                    <input
                      type="number"
                      min={0}
                      value={overseasDraft.annualSalaryUsdThousands}
                      onChange={(e) => setOverseasDraft({ ...overseasDraft, annualSalaryUsdThousands: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">잔여 계약 (년)</span>
                    <input
                      type="number"
                      min={0}
                      max={15}
                      value={overseasDraft.contractYearsRemaining}
                      onChange={(e) => setOverseasDraft({ ...overseasDraft, contractYearsRemaining: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                    />
                  </label>                  <label className="space-y-1">
                    <span className="font-bold">KBO 원소속 구단</span>
                    <select
                      value={overseasDraft.originalKboTeamId}
                      onChange={(e) =>
                        setOverseasDraft({
                          ...overseasDraft,
                          originalKboTeamId: e.target.value as TeamId | '',
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="">없음 (아마추어 직행)</option>
                      {editorTeamIds.map((tid) => (
                        <option key={tid} value={tid}>
                          {KBO_TEAMS[tid].name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-bold">병역 상태</span>
                    <select
                      value={overseasDraft.militaryStatus}
                      onChange={(e) =>
                        setOverseasDraft({
                          ...overseasDraft,
                          militaryStatus: e.target.value as OverseasEditorDraft['militaryStatus'],
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {ALL_MILITARY_STATUSES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="inline-flex items-center gap-2 pt-5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overseasDraft.returnRestrictionActive}
                      onChange={(e) =>
                        setOverseasDraft({ ...overseasDraft, returnRestrictionActive: e.target.checked })
                      }
                      className="accent-orange-600"
                    />
                    <span>제107조 2년 유예 제한 적용</span>
                  </label>
                </div>
              </div>
            ) : (
              <div className="py-16 text-center space-y-2 text-slate-500">
                <Users className="w-8 h-8 mx-auto opacity-40" />
                <div className="text-sm font-bold text-slate-700 dark:text-slate-300">
                  좌측 목록에서 편집할 선수를 선택하세요
                </div>
                <p className="text-xs">
                  KBO 10개 구단, 1·2군, 육성, 상무(군복무), FA, 해외 진출 선수를 모두 검색하고 수정할 수 있습니다.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: 신규 선수 생성 ================= */}
      {subTab === 'create' && (
        <div className="gm-card p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-black">누락 선수 직접 생성 (신규 선수 등록)</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                동일 선수 중복 등록과 잘못된 능력치·계약 범위를 자동 검증한 뒤 해당 구단 선수단에 정식 등록합니다.
              </p>
            </div>
            <button
              type="button"
              onClick={handleReviewNewPlayer}
              className="px-4 py-2 rounded-lg team-accent-btn font-black inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>생성 내용 검토 · 등록</span>
            </button>
          </div>

          {/* 신규 선수 프로필 사진 (선택) */}
          {(() => {
            const samplePl = Object.values(activeCareer.players)[0];
            const previewNewPl: Player = {
              ...samplePl,
              id: 'preview-new-player',
              permanentId: undefined,
              kboOfficialId: undefined,
              v18SourceId: undefined,
              originType: 'virtual',
              name: newPlayerForm.name.trim() || '신규 선수',
              teamId: newPlayerForm.teamId,
              rosterTier: newPlayerForm.rosterTier,
              militaryStatus: newPlayerForm.militaryStatus,
              uniformNumber:
                newPlayerForm.uniformNumber === '' ? undefined : Number(newPlayerForm.uniformNumber),
              licensedPhotoUrl: (newPlayerForm.licensedPhotoUrl ?? '').trim() || undefined,
              editorPhoto: nextEditorPhotoFlag(null, newPlayerForm.licensedPhotoUrl),
            };
            const hasNewPhoto = Boolean((newPlayerForm.licensedPhotoUrl ?? '').trim());
            const isNewDataUrl = /^data:image\//i.test((newPlayerForm.licensedPhotoUrl ?? '').trim());
            return (
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
                <PlayerPortrait
                  player={previewNewPl}
                  season={activeCareer.season}
                  size="md"
                  showTeamBadge={true}
                  showSourceTag={true}
                />
                <div className="flex-1 min-w-0 space-y-2 w-full">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 team-accent-text" />
                      <span>신규 선수 프로필 사진 (선택)</span>
                    </span>
                    {hasNewPhoto && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                        {formatEditorImageSummary(newPlayerForm.licensedPhotoUrl)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {uploadingMediaKey === 'player-create'
                          ? '처리 중...'
                          : '프로필 이미지 업로드'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                        disabled={uploadingMediaKey === 'player-create'}
                        onChange={(e) => void handlePlayerPhotoFileChange(e, 'create')}
                        className="hidden"
                      />
                    </label>
                    {hasNewPhoto && (
                      <button
                        type="button"
                        onClick={() => {
                          setNewPlayerForm({ ...newPlayerForm, licensedPhotoUrl: '' });
                          setNewPlayerPhotoUrlInput('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>사진 제거</span>
                      </button>
                    )}
                    <div className="flex items-center gap-1.5 flex-1 min-w-[220px]">
                      <input
                        type="text"
                        value={newPlayerPhotoUrlInput}
                        onChange={(e) => setNewPlayerPhotoUrlInput(e.target.value)}
                        placeholder={
                          isNewDataUrl
                            ? '업로드된 이미지 적용 중'
                            : '이미지 URL 입력 (https://...)'
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={!newPlayerPhotoUrlInput.trim()}
                        onClick={() => {
                          const u = newPlayerPhotoUrlInput.trim();
                          if (!isValidEditorImageUrl(u)) {
                            notify('올바른 이미지 URL(https:// 또는 /경로)을 입력해 주세요.', 'error');
                            return;
                          }
                          setNewPlayerForm({ ...newPlayerForm, licensedPhotoUrl: u });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold text-[11px] shrink-0 disabled:opacity-40"
                      >
                        적용
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="font-bold">선수 이름 *</span>
              <input
                type="text"
                value={newPlayerForm.name}
                onChange={(e) => setNewPlayerForm({ ...newPlayerForm, name: e.target.value })}
                placeholder="예: 홍길동"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">소속 구단 *</span>
              <select
                value={newPlayerForm.teamId}
                onChange={(e) => setNewPlayerForm({ ...newPlayerForm, teamId: e.target.value as TeamId })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
              >
                {editorTeamIds.map((tid) => (
                  <option key={tid} value={tid}>
                    {KBO_TEAMS[tid].name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold">투/타 구분 *</span>
              <select
                value={newPlayerForm.role}
                onChange={(e) => {
                  const role = e.target.value as '타자' | '투수';
                  setNewPlayerForm({
                    ...newPlayerForm,
                    role,
                    position: role === '투수' ? 'RP' : '1B',
                    pitchRole: role === '투수' ? '중간' : '선발',
                    secondaryPositions: [],
                  });
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
              >
                <option value="타자">타자</option>
                <option value="투수">투수</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold">주 포지션 *</span>
              <select
                value={newPlayerForm.position}
                onChange={(e) => {
                  const pos = e.target.value as Position;
                  if (newPlayerForm.role === '투수') {
                    const nextPitchRole: NonNullable<Player['pitchRole']> =
                      pos === 'SP'
                        ? '선발'
                        : pos === 'CL'
                          ? '마무리'
                          : newPlayerForm.pitchRole === '선발' || newPlayerForm.pitchRole === '마무리'
                            ? '중간'
                            : newPlayerForm.pitchRole;
                    setNewPlayerForm({
                      ...newPlayerForm,
                      position: pos,
                      pitchRole: nextPitchRole,
                    });
                  } else {
                    setNewPlayerForm({ ...newPlayerForm, position: pos });
                  }
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
              >
                {(newPlayerForm.role === '투수' ? PITCHER_POSITIONS : ALL_HITTER_LINEUP_POSITIONS).map((pos) => (
                  <option key={pos} value={pos}>
                    {pos === 'DH' ? 'DH (지명타자)' : pos}
                  </option>
                ))}
              </select>
            </label>

            {newPlayerForm.role === '투수' && (
              <label className="space-y-1">
                <span className="font-bold">투수 보직</span>
                <select
                  value={newPlayerForm.pitchRole}
                  onChange={(e) => {
                    const pr = e.target.value as NonNullable<Player['pitchRole']>;
                    const syncedPos: Position =
                      pr === '선발' ? 'SP' : pr === '마무리' ? 'CL' : 'RP';
                    setNewPlayerForm({
                      ...newPlayerForm,
                      pitchRole: pr,
                      position: syncedPos,
                    });
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {ALL_PITCH_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="space-y-1">
              <span className="font-bold">생년월일 (1950~{maxEditorBirthYear})</span>
              <input
                type="text"
                value={newPlayerForm.birthDate}
                placeholder={`예: ${defaultNewBirthDate}`}
                onChange={(e) => setNewPlayerForm({ ...newPlayerForm, birthDate: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">오버롤 / 포텐셜</span>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={newPlayerForm.ability}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setNewPlayerForm({
                      ...newPlayerForm,
                      ability: v,
                      potential: Math.max(v, newPlayerForm.potential),
                    });
                  }}
                  className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                />
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={newPlayerForm.potential}
                  onChange={(e) => setNewPlayerForm({ ...newPlayerForm, potential: Number(e.target.value) })}
                  className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                />
              </div>
            </label>
            <label className="space-y-1">
              <span className="font-bold">로스터 등급</span>
              <select
                value={newPlayerForm.rosterTier}
                onChange={(e) => setNewPlayerForm({ ...newPlayerForm, rosterTier: e.target.value as RosterTier })}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {ALL_ROSTER_TIERS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold">병역 상태</span>
              <select
                value={newPlayerForm.militaryStatus}
                onChange={(e) =>
                  setNewPlayerForm({ ...newPlayerForm, militaryStatus: e.target.value as NewPlayerEditorForm['militaryStatus'] })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {ALL_MILITARY_STATUSES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold">연봉 (억) / 계약기간 (년)</span>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.05"
                  min={0.33}
                  max={50}
                  value={newPlayerForm.annualSalary}
                  onChange={(e) => setNewPlayerForm({ ...newPlayerForm, annualSalary: Number(e.target.value) })}
                  className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                />
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={newPlayerForm.years}
                  onChange={(e) => setNewPlayerForm({ ...newPlayerForm, years: Number(e.target.value) })}
                  className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                />
              </div>
            </label>
            <label className="space-y-1">
              <span className="font-bold">등번호 (선택)</span>
              <input
                type="number"
                min={0}
                max={199}
                value={newPlayerForm.uniformNumber}
                onChange={(e) =>
                  setNewPlayerForm({
                    ...newPlayerForm,
                    uniformNumber: e.target.value === '' ? '' : Number(e.target.value),
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">출신 학교</span>
              <input
                type="text"
                value={newPlayerForm.school}
                onChange={(e) => setNewPlayerForm({ ...newPlayerForm, school: e.target.value })}
                placeholder="예: 경남고"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
          </div>
        </div>
      )}

      {/* ================= TAB 2.5: 구단 로고 · 이미지 ================= */}
      {subTab === 'logos' && mode === 'INGAME' && activeCareer.expansion?.profile && (
        <ExpansionColorEditor career={activeCareer} onUpdateCareer={onUpdateCareer} notify={notify} />
      )}
      {subTab === 'logos' && (
        <div className="gm-card p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-black flex items-center gap-2">
                <ImageIcon className="w-4 h-4 team-accent-text" />
                <span>KBO {editorTeamIds.length}개 구단 로고 이미지 커스터마이징</span>
                {customizedLogoCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                    사용자 로고 {customizedLogoCount}개 적용 중
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {mode === 'PREGAME'
                  ? 'PNG(투명 배경 권장)·SVG·WebP·JPG 파일을 업로드하거나 이미지 URL을 적용하면 새 게임 시작 시 모든 구단 배지·순위표·경기 화면에 반영됩니다.'
                  : '구단 로고를 업로드하거나 이미지 URL을 적용하면 현재 세이브의 대시보드·순위표·일정·선수단·뉴스 등 모든 화면에 즉시 반영됩니다.'}
              </p>
            </div>
            {customizedLogoCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  const targets = editorTeamIds.filter(
                    (tid) => Boolean(activeCustomTeamLogosMap[tid]?.trim())
                  );
                  if (targets.length === 0) return;
                  setPendingConfirm({
                    title: '구단 로고 전체 기본 복원',
                    subtitle: `사용자 지정 로고가 적용된 ${targets.length}개 구단을 모두 기본 KBO 공식 로고로 되돌립니다.`,
                    diffs: targets.map((tid) => ({
                      field: `logo-${tid}`,
                      label: KBO_TEAMS[tid].name,
                      before: formatEditorImageSummary(activeCustomTeamLogosMap[tid]),
                      after: '기본 구단 로고',
                    })),
                    onConfirm: () => {
                      let workingCareer = activeCareer;
                      const addedLogs = [];
                      for (const tid of targets) {
                        const res = applyTeamLogoEditToCareer(workingCareer, tid, '', mode);
                        workingCareer = res.nextCareer;
                        addedLogs.unshift(res.logEntry);
                      }
                      if (mode === 'INGAME') {
                        syncActiveTeamIdentityWithPatch(workingCareer.customTeamLogos ?? {}, undefined);
                        onUpdateCareer?.(workingCareer, activeCareer);
                      } else {
                        const nextStore: PreGameEditorStore = {
                          ...preGameStore,
                          updatedAt: new Date().toISOString(),
                          clubLogoOverrides: {},
                          history: [...addedLogs, ...preGameStore.history].slice(0, EDITOR_HISTORY_LIMIT),
                        };
                        if (!tryPersistPreGameUpdate(workingCareer, nextStore)) {
                          setPendingConfirm(null);
                          return;
                        }
                      }
                      setPendingConfirm(null);
                      notify(`${targets.length}개 구단 로고를 모두 기본 로고로 복원했습니다.`, 'success');
                    },
                  });
                }}
                className="px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold inline-flex items-center gap-1.5 hover:bg-rose-500/20"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>전체 기본 로고 복원</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {editorTeamIds.map((tid) => {
              const team = KBO_TEAMS[tid];
              const customUrl = activeCustomTeamLogosMap[tid] ?? '';
              const hasCustom = customUrl.trim().length > 0;
              const urlVal = logoUrlInputs[tid] ?? '';
              const isUploading = uploadingMediaKey === `logo-${tid}`;
              return (
                <div
                  key={tid}
                  className={`p-3.5 rounded-xl border transition-colors ${
                    hasCustom
                      ? 'border-emerald-500/45 bg-emerald-500/[0.04] dark:bg-emerald-500/[0.06]'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div className="flex flex-col items-center gap-1.5 shrink-0">
                      <TeamLogo
                        teamId={tid}
                        size="xl"
                        overrideUrl={hasCustom ? customUrl : activePatchLogos[tid] ?? null}
                      />
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                          hasCustom
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {hasCustom ? '사용자 로고' : activePatchLogos[tid] ? '패치 로고' : '기본 로고'}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div data-brand-raw="true">
                          <div className="font-black text-sm text-slate-900 dark:text-slate-100">
                            {team.name}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {hasCustom
                              ? formatEditorImageSummary(customUrl)
                              : `${team.shortName} · ${activePatchLogos[tid] ? '로스터 패치 로고' : '기본 공식 엠블럼'}`}
                          </div>
                        </div>
                        {hasCustom && (
                          <button
                            type="button"
                            onClick={() => handleApplyTeamLogo(tid, '')}
                            className="px-2 py-1 rounded-md border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[10px] font-bold inline-flex items-center gap-1 hover:bg-rose-500/20"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>기본 복원</span>
                          </button>
                        )}
                      </div>

                      {isTeamNameEditable(tid) && (() => {
                        const appDefName = getDefaultTeamName(tid) ?? {
                          name: team.name,
                          shortName: team.shortName,
                          stadium: team.stadium,
                        };
                        const defName = { ...appDefName, ...(activePatchNames[tid] ?? {}) };
                        const customName = activeCustomTeamNamesMap[tid];
                        const currentDisplayName = customName?.name ?? team.name;
                        const currentDisplayShort = customName?.shortName ?? team.shortName;
                        const currentDisplayStadium = customName?.stadium ?? team.stadium;
                        const nameVal = teamNameInputs[tid] ?? {
                          name: currentDisplayName,
                          shortName: currentDisplayShort,
                          stadium: currentDisplayStadium,
                        };
                        const dirty =
                          nameVal.name.trim() !== currentDisplayName ||
                          nameVal.shortName.trim() !== currentDisplayShort ||
                          nameVal.stadium.trim() !== currentDisplayStadium;
                        const submitOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
                          if (e.key === 'Enter' && dirty) {
                            e.preventDefault();
                            handleApplyTeamName(tid, nameVal.name, nameVal.shortName, nameVal.stadium);
                          }
                        };
                        return (
                          <div className="space-y-1.5" data-brand-raw="true" data-testid={`team-name-editor-${tid}`}>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={nameVal.name}
                                maxLength={TEAM_NAME_LIMITS.nameMax}
                                onChange={(e) =>
                                  setTeamNameInputs((prev) => ({ ...prev, [tid]: { ...nameVal, name: e.target.value } }))
                                }
                                onKeyDown={submitOnEnter}
                                placeholder={defName.name}
                                aria-label="구단명"
                                className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-bold"
                              />
                              <input
                                type="text"
                                value={nameVal.shortName}
                                maxLength={TEAM_NAME_LIMITS.shortNameMax}
                                onChange={(e) =>
                                  setTeamNameInputs((prev) => ({ ...prev, [tid]: { ...nameVal, shortName: e.target.value } }))
                                }
                                onKeyDown={submitOnEnter}
                                placeholder={defName.shortName}
                                aria-label="약칭"
                                className="w-24 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={nameVal.stadium}
                                maxLength={TEAM_NAME_LIMITS.stadiumMax}
                                onChange={(e) =>
                                  setTeamNameInputs((prev) => ({ ...prev, [tid]: { ...nameVal, stadium: e.target.value } }))
                                }
                                onKeyDown={submitOnEnter}
                                placeholder={`홈 구장명 (${defName.stadium})`}
                                aria-label="홈 구장명"
                                className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                              />
                              <button
                                type="button"
                                disabled={!dirty}
                                onClick={() => handleApplyTeamName(tid, nameVal.name, nameVal.shortName, nameVal.stadium)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 font-bold shrink-0 text-[11px] cursor-pointer"
                              >
                                구단·구장명 적용
                              </button>
                            </div>
                            {customName && tid !== '신생' && (
                              <button
                                type="button"
                                onClick={() => handleApplyTeamName(tid, '', '', '')}
                                className="text-[10px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                              >
                                기본값({defName.name} · {defName.stadium}) 복원
                              </button>
                            )}
                          </div>
                        );
                      })()}

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="px-3 py-1.5 rounded-lg team-accent-btn font-bold inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{isUploading ? '업로드 중...' : '로고 파일 업로드'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                            disabled={isUploading}
                            onChange={(e) => void handleTeamLogoFileChange(tid, e)}
                            className="hidden"
                          />
                        </label>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1 min-w-0">
                          <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={urlVal}
                            onChange={(e) =>
                              setLogoUrlInputs((prev) => ({ ...prev, [tid]: e.target.value }))
                            }
                            placeholder="이미지 URL 직접 입력 (https://... 또는 /logos/...)"
                            className="w-full pl-7 pr-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px]"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!urlVal.trim() || isUploading}
                          onClick={() => void handleApplyTeamLogoUrl(tid, urlVal)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 font-bold shrink-0 text-[11px]"
                        >
                          적용
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB 3: 구단 재정 · 예산 ================= */}
      {subTab === 'coaches' && (
        <CoachEditorPanel career={activeCareer} teamIds={editorTeamIds} mode={mode} onSave={handleReviewCoachSave} />
      )}

      {subTab === 'clubTools' && mode === 'INGAME' && (
        <EditorClubToolsPanel
          career={activeCareer}
          teamIds={editorTeamIds}
          onUpdateCareer={onUpdateCareer}
          notify={(msg, type) => notify(msg, type === 'err' ? 'error' : type === 'ok' ? 'success' : 'info')}
        />
      )}

      {subTab === 'leagueTools' && (
        <EditorLeagueToolsPanel
          career={activeCareer}
          teamIds={editorTeamIds}
          mode={mode}
          onUpdateCareer={onUpdateCareer}
          onPreGameRetiredAction={handlePreGameRetiredAction}
          notify={(msg, type) => notify(msg, type === 'err' ? 'error' : type === 'ok' ? 'success' : 'info')}
        />
      )}

      {subTab === 'retired' && mode === 'INGAME' && (
        <RetiredCareerEditorPanel career={activeCareer} onUpdateCareer={onUpdateCareer} notify={notify} />
      )}

      {subTab === 'finances' && (
        <div className="gm-card p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <TeamLogo teamId={financeDraft.teamId} size="md" />
              <div>
                <h3 className="text-sm font-black">
                  {KBO_TEAMS[financeDraft.teamId].name} 재정 · 예산 · 시설 에디터
                </h3>
                <p className="text-[11px] text-slate-500">
                  {mode === 'PREGAME'
                    ? '10개 구단별 새 게임 초기 자금, 구단주 예산 상한, 초기 시설 레벨을 설정합니다.'
                    : '현재 세이브의 구단 보유 현금, 예산 상한, 미지급금, 티켓 정책, 시설 레벨을 즉시 수정합니다.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {mode === 'PREGAME' && (
                <select
                  value={financeTargetTeam}
                  onChange={(e) => setFinanceTargetTeam(e.target.value as TeamId)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
                >
                  {editorTeamIds.map((tid) => (
                    <option key={tid} value={tid}>
                      {KBO_TEAMS[tid].name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={handleReviewFinancesSave}
                className="px-4 py-2 rounded-lg team-accent-btn font-black inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>변경 전후 비교 · 저장</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="font-bold">구단 보유 현금 (억 원)</span>
              <input
                type="number"
                step="5"
                min={-500}
                max={5000}
                value={financeDraft.cashBalanceBillion}
                onChange={(e) =>
                  setFinanceDraft({ ...financeDraft, cashBalanceBillion: Number(e.target.value) })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">구단주 예산 상한 (억 원)</span>
              <input
                type="number"
                step="5"
                min={30}
                max={1000}
                value={financeDraft.ownerBudgetCapBillion}
                onChange={(e) =>
                  setFinanceDraft({ ...financeDraft, ownerBudgetCapBillion: Number(e.target.value) })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">티켓 가격 정책</span>
              <select
                value={financeDraft.ticketPricePolicy}
                onChange={(e) =>
                  setFinanceDraft({
                    ...financeDraft,
                    ticketPricePolicy: e.target.value as TicketPricePolicy,
                  })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="저가">저가</option>
                <option value="표준">표준</option>
                <option value="프리미엄">프리미엄</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold">원화 미지급 채무 (억 원)</span>
              <input
                type="number"
                step="1"
                min={0}
                max={500}
                value={financeDraft.krwUnpaidBillion}
                onChange={(e) =>
                  setFinanceDraft({ ...financeDraft, krwUnpaidBillion: Number(e.target.value) })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
              />
            </label>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="font-bold text-slate-700 dark:text-slate-200">구단 4대 시설 레벨 (Lv.1 ~ Lv.5)</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {([
                ['stadiumLevel', '홈구장 시설'],
                ['academyLevel', '육성 아카데미'],
                ['marketingLevel', '마케팅 · MD'],
                ['medicalLevel', '메디컬 센터'],
              ] as const).map(([key, label]) => (
                <label
                  key={key}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1"
                >
                  <div className="font-bold">{label}</div>
                  <select
                    value={financeDraft.investments[key]}
                    onChange={(e) =>
                      setFinanceDraft({
                        ...financeDraft,
                        investments: {
                          ...financeDraft.investments,
                          [key]: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold"
                  >
                    {[1, 2, 3, 4, 5].map((lv) => (
                      <option key={lv} value={lv}>
                        Lv.{lv}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'rules' && (
        <div className="gm-card p-5 text-xs" data-testid="editor-game-rules">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-black">해고 금지 모드</h3>
              <p className="text-slate-600 dark:text-slate-300">
                시즌 평가가 아무리 낮아도 단장이 해임되지 않습니다. 경고와 예산 삭감은 그대로 적용됩니다.
              </p>
              <p className="text-[11px] text-slate-500">
                {mode === 'INGAME'
                  ? '이미 해임 통보를 받은 상태에서 켜면 통보가 취소되고 현재 구단에 남습니다.'
                  : '앞으로 시작하는 새 게임에 적용됩니다. 창단 모드도 포함됩니다.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={gmDismissalDisabled}
              aria-label="해고 금지 모드"
              onClick={handleToggleGmDismissal}
              className={`shrink-0 px-4 py-2 rounded-lg font-bold border ${
                gmDismissalDisabled
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {gmDismissalDisabled ? '켜짐' : '꺼짐'}
            </button>
          </div>
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-black">한 시즌 APB 포스팅 한도</h3>
              <p className="text-slate-600 dark:text-slate-300">
                한 구단이 한 오프시즌에 포스팅으로 해외에 보낼 수 있는 최대 인원입니다. 기본값은 1명이며, 해외 FA 진출에는 인원 제한이 없습니다.
              </p>
              <p className="text-[11px] text-slate-500">
                우리 구단과 AI 구단에 똑같이 구단별로 적용됩니다. 7시즌 자격과 신청 기간(11/1~12/5)은 그대로입니다.
                {mode === 'PREGAME' ? ' 앞으로 시작하는 새 게임에 적용되며 창단 모드도 포함됩니다.' : ''}
              </p>
            </div>
            <select
              aria-label="한 시즌 APB 포스팅 한도"
              value={mlbPostingLimit}
              onChange={(e) => handleChangeMlbPostingLimit(Number(e.target.value))}
              className="shrink-0 px-3 py-2 rounded-lg font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            >
              {Array.from({ length: MAX_MLB_POSTINGS_PER_SEASON }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}명{n === 1 ? ' (기본)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-black">부상 방지 모드</h3>
              <p className="text-slate-600 dark:text-slate-300">
                경기 중 및 경기 후 발생하는 모든 선수 부상을 차단합니다. (기존에 이미 부상 중인 선수는 회복되거나 에디터로 완치해야 합니다.)
              </p>
              <p className="text-[11px] text-slate-500">
                {mode === 'PREGAME'
                  ? '앞으로 시작하는 새 게임에 적용됩니다. 창단 모드도 포함됩니다.'
                  : '현재 세이브의 모든 리그 경기 시뮬레이션에 즉시 적용됩니다.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={editorNoInjuries}
              aria-label="부상 방지 모드"
              onClick={() => handleToggleSandboxRule('editorNoInjuries', '부상 방지 모드')}
              className={`shrink-0 px-4 py-2 rounded-lg font-bold border ${
                editorNoInjuries
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {editorNoInjuries ? '켜짐' : '꺼짐'}
            </button>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-black">트레이드 무조건 수락 모드</h3>
              <p className="text-slate-600 dark:text-slate-300">
                상대 AI 구단이 구단주·전력 가치 판단을 생략하고 모든 정상 트레이드 제안을 즉시 수락합니다.
              </p>
              <p className="text-[11px] text-slate-500">
                {mode === 'PREGAME'
                  ? '앞으로 시작하는 새 게임에 적용됩니다.'
                  : '트레이드 화면에서 제안을 제출하면 가치 차이와 무관하게 즉시 성사됩니다.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={editorForceTrades}
              aria-label="트레이드 무조건 수락 모드"
              onClick={() => handleToggleSandboxRule('editorForceTrades', '트레이드 무조건 수락 모드')}
              className={`shrink-0 px-4 py-2 rounded-lg font-bold border ${
                editorForceTrades
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {editorForceTrades ? '켜짐' : '꺼짐'}
            </button>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-black">스카우팅 안개 전체 해제 (능력치 완전 공개)</h3>
              <p className="text-slate-600 dark:text-slate-300">
                타 구단 선수와 유망주의 능력치 오차(스카우팅 안개)를 제거하고 정확한 실제 능력치를 바로 표시합니다.
              </p>
              <p className="text-[11px] text-slate-500">
                {mode === 'PREGAME'
                  ? '앞으로 시작하는 새 게임에 적용됩니다.'
                  : '선수 상세·FA·트레이드·스카우팅 화면에서 모든 선수의 실제 OVR/POT가 즉시 표시됩니다.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={editorRevealAllRatings}
              aria-label="스카우팅 안개 전체 해제"
              onClick={() => handleToggleSandboxRule('editorRevealAllRatings', '스카우팅 안개 전체 해제')}
              className={`shrink-0 px-4 py-2 rounded-lg font-bold border ${
                editorRevealAllRatings
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {editorRevealAllRatings ? '켜짐' : '꺼짐'}
            </button>
          </div>
        </div>
      )}

      {/* ================= TAB 4: 수정 내역 · 복구 ================= */}
      {subTab === 'history' && (
        <div className="gm-card p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-black">에디터 수정 내역 ({historyList.length}건)</h3>
              <p className="text-[11px] text-slate-500">
                모든 변경 전후 이력이 기록되며 직전 변경 취소(Undo) 또는 전체 원본 복구가 가능합니다.
              </p>
              {historyList.length >= EDITOR_HISTORY_LIMIT && (
                <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  목록에는 최근 {EDITOR_HISTORY_LIMIT}건만 표시됩니다. 목록에서 빠진 이전 수정도 게임에는 그대로 적용되어 있습니다.
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {mode === 'PREGAME' && (
                <>
                  <button
                    type="button"
                    onClick={handleExportPreGamePreset}
                    className="px-3 py-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-bold inline-flex items-center gap-1 hover:bg-indigo-500/20"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>프리셋 JSON 내보내기</span>
                  </button>
                  <label className="px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold inline-flex items-center gap-1 hover:bg-emerald-500/20 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>프리셋 JSON 불러오기</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={(e) => void handleImportPreGamePreset(e)}
                      className="hidden"
                    />
                  </label>
                </>
              )}
              <button
                type="button"
                disabled={historyList.length === 0}
                onClick={handleUndoLast}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold disabled:opacity-40 inline-flex items-center gap-1"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>직전 변경 취소</span>
              </button>
              <button
                type="button"
                disabled={totalChangesCount === 0 && historyList.length === 0}
                onClick={handleRestoreAllOriginals}
                className="px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold disabled:opacity-40 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>전체 원본 복구</span>
              </button>
            </div>
          </div>

          {historyList.length === 0 ? (
            <div className="py-10 text-center text-slate-500">아직 기록된 에디터 수정 내역이 없습니다.</div>
          ) : (
            <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1" data-brand-raw="true">
              {historyList.map((entry, idx) => (
                <div
                  key={entry.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold">
                      {idx === 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px]">
                          최신
                        </span>
                      )}
                      <span>{entry.summary}</span>
                    </div>
                    <span className="font-mono-stats text-[10px] text-slate-400">
                      {entry.timestamp.slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {entry.diffs.map((d, di) => (
                      <span
                        key={`${entry.id}-${di}`}
                        className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-mono-stats"
                      >
                        <strong className="font-sans">{d.label}:</strong> {d.before} →{' '}
                        <span className="team-accent-text font-bold">{d.after}</span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= CONFIRMATION MODAL: 변경 전후 비교 ================= */}
      {pendingConfirm && (
        <div className="ui-popup fixed inset-0 z-[90] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-black text-sm">
                <Shield className="w-4 h-4 team-accent-text" />
                <span>{pendingConfirm.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {pendingConfirm.subtitle}
              </p>

              {pendingConfirm.warnings && pendingConfirm.warnings.length > 0 && (
                <div className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300 space-y-1">
                  {pendingConfirm.warnings.map((w, i) => (
                    <div key={i} className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 sticky top-0">
                    <tr>
                      <th className="py-2 px-3">항목</th>
                      <th className="py-2 px-3">변경 전</th>
                      <th className="py-2 px-3">변경 후</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-stats">
                    {pendingConfirm.diffs.map((d, i) => (
                      <tr key={i}>
                        <td className="py-1.5 px-3 font-sans font-bold">{d.label}</td>
                        <td className="py-1.5 px-3 text-slate-500">{d.before}</td>
                        <td className="py-1.5 px-3 font-bold text-emerald-700 dark:text-emerald-400">
                          {d.after}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-bold"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={pendingConfirm.onConfirm}
                  className="px-4 py-2 rounded-lg team-accent-btn font-black inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>확정 저장</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
