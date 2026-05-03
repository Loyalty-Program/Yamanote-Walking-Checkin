import { useEffect, useMemo, useState } from 'react'
import { APP_VERSION } from './constants'
import './App.css'

type Direction = 'inner' | 'outer'
type AppStatus = 'idle' | 'running' | 'completed'
type Tab = 'checkin' | 'logs' | 'summary' | 'settings'

type Station = {
  id: string
  name: string
}

type PositionSnapshot = {
  latitude: number | null
  longitude: number | null
  accuracy: number | null
  capturedAt: string | null
  success: boolean
  errorReason: string | null
}

type CheckinLog = {
  stationName: string
  stationOrder: number
  arrivedAt: string
  segmentMs: number
  cumulativeMs: number
  latitude: number | null
  longitude: number | null
  accuracy: number | null
  positionCapturedAt: string | null
  positionSuccess: boolean
  positionErrorReason: string | null
  fatigue: string
  memo: string
  isManualEdited: boolean
  isStartPoint?: boolean
}

type AppState = {
  status: AppStatus
  startStationId: string
  direction: Direction
  startedAt: string | null
  route: Station[]
  logs: CheckinLog[]
}

type DraftNote = {
  fatigue: string
  memo: string
}

type SavedCheckinLog = CheckinLog & {
  footPain?: string
  supply?: string
  footPainLevel?: string
  nutrition?: string
}

type SavedAppState = Partial<Omit<AppState, 'logs'>> & {
  logs?: SavedCheckinLog[]
}

const STORAGE_KEY = 'yamanote-walking-checkin-state-v1'
const RESET_CONFIRM_MESSAGE = '現在の記録をすべて削除し、最初からやり直します。よろしいですか？'

const STATIONS: Station[] = [
  { id: 'tokyo', name: '東京' },
  { id: 'kanda', name: '神田' },
  { id: 'akihabara', name: '秋葉原' },
  { id: 'okachimachi', name: '御徒町' },
  { id: 'ueno', name: '上野' },
  { id: 'uguisudani', name: '鶯谷' },
  { id: 'nippori', name: '日暮里' },
  { id: 'nishi-nippori', name: '西日暮里' },
  { id: 'tabata', name: '田端' },
  { id: 'komagome', name: '駒込' },
  { id: 'sugamo', name: '巣鴨' },
  { id: 'otsuka', name: '大塚' },
  { id: 'ikebukuro', name: '池袋' },
  { id: 'mejiro', name: '目白' },
  { id: 'takadanobaba', name: '高田馬場' },
  { id: 'shin-okubo', name: '新大久保' },
  { id: 'shinjuku', name: '新宿' },
  { id: 'yoyogi', name: '代々木' },
  { id: 'harajuku', name: '原宿' },
  { id: 'shibuya', name: '渋谷' },
  { id: 'ebisu', name: '恵比寿' },
  { id: 'meguro', name: '目黒' },
  { id: 'gotanda', name: '五反田' },
  { id: 'osaki', name: '大崎' },
  { id: 'shinagawa', name: '品川' },
  { id: 'takanawa-gateway', name: '高輪ゲートウェイ' },
  { id: 'tamachi', name: '田町' },
  { id: 'hamamatsucho', name: '浜松町' },
  { id: 'shimbashi', name: '新橋' },
  { id: 'yurakucho', name: '有楽町' },
]

const createInitialState = (): AppState => ({
  status: 'idle',
  startStationId: 'tokyo',
  direction: 'outer',
  startedAt: null,
  route: [],
  logs: [],
})

const buildRoute = (startStationId: string, direction: Direction): Station[] => {
  const ordered = direction === 'outer' ? STATIONS : [...STATIONS].reverse()
  const startIndex = ordered.findIndex((station) => station.id === startStationId)
  const safeStartIndex = startIndex >= 0 ? startIndex : 0
  return [...ordered.slice(safeStartIndex), ...ordered.slice(0, safeStartIndex)]
}

const sanitizeLog = (log: SavedCheckinLog, index: number): CheckinLog => ({
  stationName: log.stationName ?? '',
  stationOrder: log.stationOrder ?? index + 1,
  arrivedAt: log.arrivedAt ?? new Date().toISOString(),
  segmentMs: log.segmentMs ?? 0,
  cumulativeMs: log.cumulativeMs ?? 0,
  latitude: log.latitude ?? null,
  longitude: log.longitude ?? null,
  accuracy: log.accuracy ?? null,
  positionCapturedAt: log.positionCapturedAt ?? null,
  positionSuccess: log.positionSuccess ?? false,
  positionErrorReason: log.positionErrorReason ?? null,
  fatigue: log.fatigue ?? '',
  memo: log.memo ?? '',
  isManualEdited: log.isManualEdited ?? false,
  isStartPoint: log.isStartPoint ?? index === 0,
})

const recalculateLogs = (logs: CheckinLog[], startedAt: string | null) => {
  if (!startedAt) return logs
  return logs.map((log, index) => {
    const previousTime = index === 0 ? startedAt : logs[index - 1].arrivedAt
    const arrived = new Date(log.arrivedAt).getTime()
    return {
      ...log,
      segmentMs: index === 0 ? 0 : arrived - new Date(previousTime).getTime(),
      cumulativeMs: arrived - new Date(startedAt).getTime(),
    }
  })
}

const sanitizeState = (saved: string | null): AppState => {
  if (!saved) return createInitialState()

  try {
    const parsed = JSON.parse(saved) as SavedAppState
    const initial = createInitialState()
    const state: AppState = {
      ...initial,
      ...parsed,
      status: parsed.status === 'running' || parsed.status === 'completed' ? parsed.status : 'idle',
      direction: parsed.direction === 'inner' ? 'inner' : 'outer',
      route: Array.isArray(parsed.route) ? parsed.route : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs.map(sanitizeLog) : [],
    }
    return { ...state, logs: recalculateLogs(state.logs, state.startedAt) }
  } catch {
    return createInitialState()
  }
}

const formatDateTime = (iso: string | null) => {
  if (!iso) return '-'
  return new Intl.DateTimeFormat('ja-JP', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(iso))
}

const formatForInput = (iso: string) => {
  const date = new Date(iso)
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

const inputToIso = (value: string) => new Date(value).toISOString()

const formatDuration = (ms: number | null | undefined) => {
  if (!ms || ms < 0) return '00:00:00'
  const totalSeconds = Math.floor(ms / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':')
}

const formatSegmentDuration = (log: CheckinLog) => (log.isStartPoint ? 'スタート' : formatDuration(log.segmentMs))

const formatShortDuration = (ms: number | null | undefined) => {
  if (!ms || ms < 0) return '0分'
  const totalMinutes = Math.round(ms / 60000)
  if (totalMinutes < 60) return `${totalMinutes}分`
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return `${hours}時間${minutes}分`
}

const getGeolocation = (): Promise<PositionSnapshot> =>
  new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve({
        latitude: null,
        longitude: null,
        accuracy: null,
        capturedAt: null,
        success: false,
        errorReason: 'このブラウザでは位置情報を利用できません。',
      })
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          capturedAt: new Date(position.timestamp).toISOString(),
          success: true,
          errorReason: null,
        })
      },
      (error) => {
        const reasons: Record<number, string> = {
          1: '位置情報の利用が拒否されました。',
          2: '現在地を取得できませんでした。',
          3: '位置情報の取得がタイムアウトしました。',
        }
        resolve({
          latitude: null,
          longitude: null,
          accuracy: null,
          capturedAt: null,
          success: false,
          errorReason: reasons[error.code] ?? error.message,
        })
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    )
  })

const downloadFile = (content: string, filename: string, type: string) => {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

const escapeCsv = (value: string | number | boolean | null) => {
  const text = value === null ? '' : String(value)
  return `"${text.replaceAll('"', '""')}"`
}

function App() {
  const [appState, setAppState] = useState<AppState>(() => sanitizeState(localStorage.getItem(STORAGE_KEY)))
  const [activeTab, setActiveTab] = useState<Tab>('checkin')
  const [draft, setDraft] = useState<DraftNote>({ fatigue: '', memo: '' })
  const [isLocating, setIsLocating] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState))
  }, [appState])

  useEffect(() => {
    if (appState.status !== 'running') return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [appState.status])

  const nextStation = appState.route[appState.logs.length]
  const lastLog = appState.logs.at(-1)
  const previousLog = appState.logs.at(-2)
  const totalMs = appState.status === 'completed' ? lastLog?.cumulativeMs : null
  const elapsedMs = appState.startedAt
    ? (appState.status === 'completed' ? new Date(lastLog?.arrivedAt ?? appState.startedAt).getTime() : now) -
      new Date(appState.startedAt).getTime()
    : 0

  const stats = useMemo(() => {
    if (appState.logs.length === 0) return null
    const validSegments = appState.logs.filter((log) => !log.isStartPoint && log.segmentMs >= 0)
    const shortest = validSegments.length
      ? validSegments.reduce((min, log) => (log.segmentMs < min.segmentMs ? log : min), validSegments[0])
      : null
    const longest = validSegments.length
      ? validSegments.reduce((max, log) => (log.segmentMs > max.segmentMs ? log : max), validSegments[0])
      : null
    const averageMs = validSegments.length
      ? validSegments.reduce((sum, log) => sum + log.segmentMs, 0) / validSegments.length
      : 0
    const fatigueLogs = appState.logs.filter((log) => log.fatigue !== '' && !Number.isNaN(Number(log.fatigue)))
    const maxFatigue = fatigueLogs.length
      ? fatigueLogs.reduce((max, log) => (Number(log.fatigue) > Number(max.fatigue) ? log : max), fatigueLogs[0])
      : null
    return { shortest, longest, averageMs, maxFatigue }
  }, [appState.logs])

  const startWalk = async () => {
    if (isLocating) return
    const startedAt = new Date().toISOString()
    const route = buildRoute(appState.startStationId, appState.direction)
    const startStation = route[0]
    setIsLocating(true)
    const position = await getGeolocation()
    setIsLocating(false)

    const startLog: CheckinLog = {
      stationName: startStation.name,
      stationOrder: 1,
      arrivedAt: startedAt,
      segmentMs: 0,
      cumulativeMs: 0,
      latitude: position.latitude,
      longitude: position.longitude,
      accuracy: position.accuracy,
      positionCapturedAt: position.capturedAt,
      positionSuccess: position.success,
      positionErrorReason: position.errorReason,
      fatigue: '',
      memo: 'スタート地点',
      isManualEdited: false,
      isStartPoint: true,
    }

    setAppState((current) => ({
      ...current,
      status: route.length === 1 ? 'completed' : 'running',
      startedAt,
      route,
      logs: [startLog],
    }))
    setDraft({ fatigue: '', memo: '' })
    setNow(Date.now())
    setActiveTab('checkin')
  }

  const checkIn = async () => {
    if (!nextStation || !appState.startedAt || isLocating) return
    const arrivedAt = new Date().toISOString()
    setIsLocating(true)
    const position = await getGeolocation()
    setIsLocating(false)

    setAppState((current) => {
      if (!current.startedAt) return current
      const previousTime = current.logs.at(-1)?.arrivedAt ?? current.startedAt
      const newLog: CheckinLog = {
        stationName: nextStation.name,
        stationOrder: current.logs.length + 1,
        arrivedAt,
        segmentMs: new Date(arrivedAt).getTime() - new Date(previousTime).getTime(),
        cumulativeMs: new Date(arrivedAt).getTime() - new Date(current.startedAt).getTime(),
        latitude: position.latitude,
        longitude: position.longitude,
        accuracy: position.accuracy,
        positionCapturedAt: position.capturedAt,
        positionSuccess: position.success,
        positionErrorReason: position.errorReason,
        fatigue: draft.fatigue,
        memo: draft.memo,
        isManualEdited: false,
      }
      const logs = [...current.logs, newLog]
      return {
        ...current,
        status: logs.length >= current.route.length ? 'completed' : 'running',
        logs,
      }
    })
    setDraft({ fatigue: '', memo: '' })
  }

  const undoLastCheckin = () => {
    if (appState.logs.length <= 1) return
    if (!window.confirm('直前のチェックインを取り消しますか？')) return
    setAppState((current) => ({
      ...current,
      status: 'running',
      logs: current.logs.slice(0, -1),
    }))
  }

  const updateArrivalTime = (index: number, value: string) => {
    setAppState((current) => {
      const arrivedAt = inputToIso(value)
      const startedAt = index === 0 ? arrivedAt : current.startedAt
      const logs = current.logs.map((log, logIndex) =>
        logIndex === index ? { ...log, arrivedAt, isManualEdited: true } : log,
      )
      return { ...current, startedAt, logs: recalculateLogs(logs, startedAt) }
    })
  }

  const updateLogText = (index: number, field: keyof DraftNote, value: string) => {
    setAppState((current) => ({
      ...current,
      logs: current.logs.map((log, logIndex) => (logIndex === index ? { ...log, [field]: value } : log)),
    }))
  }

  const resetData = () => {
    if (!window.confirm(RESET_CONFIRM_MESSAGE)) return
    localStorage.removeItem(STORAGE_KEY)
    setAppState(createInitialState())
    setDraft({ fatigue: '', memo: '' })
    setActiveTab('checkin')
  }

  const exportJson = () => {
    downloadFile(JSON.stringify(appState, null, 2), 'yamanote-checkin.json', 'application/json;charset=utf-8')
  }

  const exportCsv = () => {
    const headers = [
      '駅名',
      '駅順',
      '区間名',
      '到着時刻',
      '区間時間',
      '累計時間',
      '緯度',
      '経度',
      '位置精度',
      '位置取得時刻',
      '位置情報取得成否',
      '位置情報取得失敗理由',
      '疲労度',
      'メモ',
      '手動修正フラグ',
      '開始地点フラグ',
    ]
    const rows = appState.logs.map((log, index) => [
      log.stationName,
      log.stationOrder,
      log.isStartPoint ? `スタート：${log.stationName}` : `${appState.logs[index - 1]?.stationName ?? 'スタート'} → ${log.stationName}`,
      log.arrivedAt,
      log.isStartPoint ? 'スタート' : formatDuration(log.segmentMs),
      formatDuration(log.cumulativeMs),
      log.latitude,
      log.longitude,
      log.accuracy,
      log.positionCapturedAt,
      log.positionSuccess,
      log.positionErrorReason,
      log.fatigue,
      log.memo,
      log.isManualEdited,
      Boolean(log.isStartPoint),
    ])
    const csv = `\uFEFF${[headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n')}`
    downloadFile(csv, 'yamanote-checkin.csv', 'text/csv;charset=utf-8')
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">山手線徒歩一周</p>
          <h1>チェックイン記録</h1>
        </div>
        <span className={`status-badge status-${appState.status}`}>
          {appState.status === 'idle' ? '開始前' : appState.status === 'running' ? '進行中' : '完了'}
        </span>
      </header>

      {appState.status === 'idle' && (
        <section className="panel start-panel">
          <h2>スタート設定</h2>
          <label>
            開始駅
            <select
              value={appState.startStationId}
              onChange={(event) => setAppState((current) => ({ ...current, startStationId: event.target.value }))}
            >
              {STATIONS.map((station) => (
                <option key={station.id} value={station.id}>
                  {station.name}
                </option>
              ))}
            </select>
          </label>
          <div className="segmented" role="group" aria-label="進行方向">
            <button
              type="button"
              className={appState.direction === 'outer' ? 'active' : ''}
              onClick={() => setAppState((current) => ({ ...current, direction: 'outer' }))}
            >
              外回り
            </button>
            <button
              type="button"
              className={appState.direction === 'inner' ? 'active' : ''}
              onClick={() => setAppState((current) => ({ ...current, direction: 'inner' }))}
            >
              内回り
            </button>
          </div>
          {isLocating && <p className="locating">位置情報を取得中...</p>}
          <button type="button" className="primary-button" onClick={startWalk} disabled={isLocating}>
            スタート
          </button>
        </section>
      )}

      {appState.status !== 'idle' && (
        <>
          {activeTab === 'checkin' && (
            <section className="panel checkin-panel">
              <div className="progress-panel">
                <div className="progress-line">
                  <span>現在の進捗</span>
                  <strong>
                    {appState.logs.length} / {appState.route.length} 駅
                  </strong>
                </div>
                <div className="progress-line">
                  <span>{appState.status === 'completed' ? '状態' : '次の駅'}</span>
                  <strong>{appState.status === 'completed' ? '一周完了' : `${nextStation?.name ?? '-'}駅`}</strong>
                </div>
                <div className="progress-line">
                  <span>経過時間</span>
                  <strong>{formatDuration(elapsedMs)}</strong>
                </div>
                <div className="recent-segment">
                  {lastLog
                    ? lastLog.isStartPoint
                      ? `直近：スタート：${lastLog.stationName}`
                      : `直近：${previousLog?.stationName ?? 'スタート'} → ${lastLog.stationName} ${formatShortDuration(lastLog.segmentMs)}`
                    : '直近：まだチェックインはありません'}
                </div>
              </div>

              <div className="last-checkin">
                {lastLog ? (
                  <>
                    <span>{lastLog.isStartPoint ? 'スタート地点' : '最後のチェックイン'}</span>
                    <strong>{lastLog.stationName}駅</strong>
                    <p>
                      {formatDateTime(lastLog.arrivedAt)} / 区間 {formatSegmentDuration(lastLog)}
                    </p>
                    <p>
                      {lastLog.positionSuccess
                        ? `位置情報：取得済み ±${Math.round(lastLog.accuracy ?? 0)}m`
                        : '位置情報：未取得'}
                    </p>
                  </>
                ) : (
                  <p>まだチェックインはありません</p>
                )}
              </div>

              {appState.status === 'completed' ? (
                <div className="done-block">
                  <p>一周完了</p>
                  <strong>{formatDuration(totalMs)}</strong>
                </div>
              ) : (
                <>
                  <div className="next-station">
                    <span>次の駅</span>
                    <strong>{nextStation?.name}駅</strong>
                  </div>
                  <div className="note-grid">
                    <label className="fatigue-control">
                      <span>疲労度：{draft.fatigue === '' ? '未入力' : `${draft.fatigue} / 10`}</span>
                      <input
                        type="range"
                        min="0"
                        max="10"
                        step="1"
                        value={draft.fatigue === '' ? '0' : draft.fatigue}
                        onChange={(event) => setDraft({ ...draft, fatigue: event.target.value })}
                      />
                      <button type="button" className="small-button" onClick={() => setDraft({ ...draft, fatigue: '' })}>
                        疲労度を未入力にする
                      </button>
                    </label>
                    <label>
                      メモ
                      <textarea
                        value={draft.memo}
                        onChange={(event) => setDraft({ ...draft, memo: event.target.value })}
                        placeholder="信号待ち、休憩など"
                      />
                    </label>
                  </div>
                  {isLocating && <p className="locating">位置情報を取得中...</p>}
                  <button type="button" className="primary-button checkin-button" onClick={checkIn} disabled={isLocating}>
                    {nextStation?.name}駅にチェックイン
                  </button>
                </>
              )}

              <button type="button" className="secondary-button" onClick={undoLastCheckin} disabled={appState.logs.length <= 1 || isLocating}>
                直前チェックイン取り消し
              </button>
              <button type="button" className="quiet-danger-button" onClick={resetData} disabled={isLocating}>
                最初からやり直す
              </button>
            </section>
          )}

          {activeTab === 'logs' && (
            <section className="panel">
              <h2>駅ログ一覧</h2>
              <div className="log-list">
                {appState.logs.map((log, index) => (
                  <article className="log-card" key={`${log.stationOrder}-${log.stationName}`}>
                    <div className="log-head">
                      <strong>
                        {log.stationOrder}. {log.stationName}駅
                      </strong>
                      {log.isStartPoint && <span>スタート</span>}
                      {log.isManualEdited && <span>手動修正</span>}
                    </div>
                    <label>
                      到着時刻
                      <input type="datetime-local" value={formatForInput(log.arrivedAt)} onChange={(event) => updateArrivalTime(index, event.target.value)} />
                    </label>
                    <div className="time-row">
                      <span>区間 {formatSegmentDuration(log)}</span>
                      <span>累計 {formatDuration(log.cumulativeMs)}</span>
                      <span>疲労度 {log.fatigue === '' ? '未入力' : `${log.fatigue} / 10`}</span>
                    </div>
                    <div className="position-row">
                      {log.positionSuccess
                        ? `位置 ${log.latitude?.toFixed(6)}, ${log.longitude?.toFixed(6)} / 精度 ${Math.round(log.accuracy ?? 0)}m`
                        : `位置取得失敗: ${log.positionErrorReason ?? '不明'}`}
                    </div>
                    <div className="note-grid compact">
                      <label className="fatigue-control">
                        <span>疲労度：{log.fatigue === '' ? '未入力' : `${log.fatigue} / 10`}</span>
                        <input
                          type="range"
                          min="0"
                          max="10"
                          step="1"
                          value={log.fatigue === '' ? '0' : log.fatigue}
                          onChange={(event) => updateLogText(index, 'fatigue', event.target.value)}
                        />
                        <button type="button" className="small-button" onClick={() => updateLogText(index, 'fatigue', '')}>
                          疲労度を未入力にする
                        </button>
                      </label>
                      <label>
                        メモ
                        <textarea value={log.memo} onChange={(event) => updateLogText(index, 'memo', event.target.value)} />
                      </label>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {activeTab === 'summary' && (
            <section className="panel">
              <h2>サマリー</h2>
              <div className="summary-grid">
                <div>
                  <span>総合時間</span>
                  <strong>{formatDuration(totalMs ?? lastLog?.cumulativeMs ?? 0)}</strong>
                </div>
                <div>
                  <span>チェックイン</span>
                  <strong>{appState.logs.length}駅</strong>
                </div>
                <div>
                  <span>最短区間</span>
                  <strong>{stats?.shortest ? `${stats.shortest.stationName} ${formatDuration(stats.shortest.segmentMs)}` : '-'}</strong>
                </div>
                <div>
                  <span>最長区間</span>
                  <strong>{stats?.longest ? `${stats.longest.stationName} ${formatDuration(stats.longest.segmentMs)}` : '-'}</strong>
                </div>
                <div>
                  <span>平均区間</span>
                  <strong>{stats ? formatDuration(stats.averageMs) : '-'}</strong>
                </div>
                <div>
                  <span>最大疲労度</span>
                  <strong>{stats?.maxFatigue ? `${stats.maxFatigue.stationName} ${stats.maxFatigue.fatigue} / 10` : '-'}</strong>
                </div>
              </div>
            </section>
          )}

          {activeTab === 'settings' && (
            <section className="panel">
              <h2>設定 / データ出力</h2>
              <div className="action-stack">
                <button type="button" className="secondary-button" onClick={exportCsv}>
                  CSV出力
                </button>
                <button type="button" className="secondary-button" onClick={exportJson}>
                  JSON出力
                </button>
                <button type="button" className="danger-button" onClick={resetData}>
                  最初からやり直す
                </button>
              </div>
              <p className="app-version">App version: {APP_VERSION}</p>
            </section>
          )}

          <nav className="bottom-tabs" aria-label="画面切り替え">
            <button type="button" className={activeTab === 'checkin' ? 'active' : ''} onClick={() => setActiveTab('checkin')}>
              記録
            </button>
            <button type="button" className={activeTab === 'logs' ? 'active' : ''} onClick={() => setActiveTab('logs')}>
              ログ
            </button>
            <button type="button" className={activeTab === 'summary' ? 'active' : ''} onClick={() => setActiveTab('summary')}>
              集計
            </button>
            <button type="button" className={activeTab === 'settings' ? 'active' : ''} onClick={() => setActiveTab('settings')}>
              出力
            </button>
          </nav>
        </>
      )}
    </main>
  )
}

export default App
