import { Player, type PlayerRef } from "@remotion/player";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BadgeCheck,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clapperboard,
  Clock3,
  Download,
  Eye,
  Film,
  FolderOpen,
  Headphones,
  Layers2,
  LoaderCircle,
  MoreHorizontal,
  MousePointer2,
  Pause,
  Play,
  Plus,
  ScanSearch,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
  WandSparkles,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { defaultProject } from "../data/default-project";
import { motionRecipes } from "../motion/recipes";
import {
  StudioProjectSchema,
  formatTimecode,
  inspectProject,
  type ProjectIssue,
  type StudioProject,
  type StudioShot,
} from "../schema/project";
import { ForgeComposition } from "../player/Composition";
import { ReferenceView } from "./ReferenceView";
import { ReviewView } from "./ReviewView";
import { StatusIcon, type IconName, type PageKey } from "./shared";
import { ToastStack, type ToastMessage } from "./ToastStack";
import { useKeyboardShortcuts } from "./useKeyboardShortcuts";
import { getTimeLabel, projectDurationSeconds, slugify } from "./utils";

type ProjectEnvelope = {
  project: StudioProject;
  issues: ProjectIssue[];
  writable?: boolean;
  projectPath?: string;
};
type RenderJob = {
  id: string;
  status: "queued" | "rendering" | "complete" | "failed";
  progress: number;
  output?: string;
  error?: string;
};

const pages: { id: PageKey; label: string; icon: IconName; number: string }[] =
  [
    { id: "studio", label: "工作台", icon: "layout", number: "01" },
    { id: "reference", label: "参考拆解", icon: "scan", number: "02" },
    { id: "library", label: "动效库", icon: "layers", number: "03" },
    { id: "review", label: "成片审阅", icon: "check", number: "04" },
  ];

const pageTitles: Record<PageKey, { title: string; subtitle: string }> = {
  studio: { title: "制作工作台", subtitle: "故事板 · 预览 · 渲染" },
  reference: { title: "参考拆解", subtitle: "本地抽帧 · 节奏标记 · 镜头规划" },
  library: { title: "动效库", subtitle: "小而清晰 · 可复用的镜头语法" },
  review: { title: "成片审阅", subtitle: "连续播放 · 帧级证据 · 可执行修改" },
};

function Button({
  children,
  onClick,
  variant = "ghost",
  disabled = false,
  className = "",
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "ghost" | "primary" | "subtle";
  disabled?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type={onClick ? "button" : "submit"}
      className={`button button-${variant} ${className}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
    >
      {children}
    </button>
  );
}

function ProjectModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (title: string, summary: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [error, setError] = useState("");
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="project-modal"
        onSubmit={(event) => {
          event.preventDefault();
          if (!title.trim()) return setError("请先填写项目名称");
          onCreate(title.trim(), summary.trim());
        }}
      >
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="关闭"
        >
          <X size={16} />
        </button>
        <span className="eyebrow">NEW LOCAL PROJECT</span>
        <h2>让下一条故事开始</h2>
        <p>创建一个本地项目，继承时间线、分镜、素材和审片结构。</p>
        <label>
          项目名称
          <input
            autoFocus
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setError("");
            }}
            placeholder="例如：Quiet product film"
            maxLength={90}
          />
        </label>
        <label>
          一句话目标
          <textarea
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            placeholder="这支片子要让观众理解什么？"
            rows={3}
            maxLength={240}
          />
        </label>
        {error && <div className="inline-error">{error}</div>}
        <div className="modal-actions">
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary">
            创建项目 <ArrowRight size={15} />
          </Button>
        </div>
      </form>
    </div>
  );
}

function Header({
  page,
  project,
  saveState,
  renderJob,
  onSave,
  onExport,
  onImport,
  onRender,
  onNewProject,
}: {
  page: PageKey;
  project: StudioProject;
  saveState: string;
  renderJob: RenderJob | null;
  onSave: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onRender: () => void;
  onNewProject: () => void;
}) {
  const importInput = useRef<HTMLInputElement>(null);
  const heading = pageTitles[page];
  const isRendering =
    renderJob?.status === "queued" || renderJob?.status === "rendering";
  return (
    <header className="topbar">
      <div className="mobile-brand">
        <span className="brand-mark">
          <Activity size={17} />
        </span>
        <span>MOTION FORGE</span>
      </div>
      <div className="topbar-heading">
        <span className="crumb">
          Motion Forge <ChevronRight size={12} /> {project.title}
        </span>
        <h1>
          {heading.title}
          <span> · {heading.subtitle}</span>
        </h1>
      </div>
      <div className="topbar-actions">
        <span className="save-indicator">
          <i className={saveState === "saved" ? "is-saved" : ""} />
          {saveState === "saved"
            ? "本地已保存"
            : saveState === "saving"
              ? "正在保存"
              : "本地草稿"}
        </span>
        <div className="header-divider" />
        <input
          ref={importInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onImport(file);
            event.target.value = "";
          }}
        />
        <Button
          variant="ghost"
          className="header-import"
          onClick={() => importInput.current?.click()}
          title="导入项目 JSON"
        >
          <FolderOpen size={15} />
          <span>导入</span>
        </Button>
        <Button variant="ghost" onClick={onSave} title="保存到本机">
          <Save size={15} />
          <span>保存</span>
        </Button>
        <Button variant="subtle" onClick={onExport}>
          <Download size={15} />
          <span>项目 JSON</span>
        </Button>
        <Button variant="primary" onClick={onRender} disabled={isRendering}>
          {isRendering ? (
            <LoaderCircle className="spin" size={15} />
          ) : (
            <Clapperboard size={15} />
          )}
          <span>
            {isRendering
              ? `渲染中 ${Math.round((renderJob?.progress ?? 0) * 100)}%`
              : "渲染成片"}
          </span>
        </Button>
        {page !== "studio" && (
          <Button variant="ghost" className="header-new" onClick={onNewProject}>
            <Plus size={15} />
            <span>新建</span>
          </Button>
        )}
      </div>
    </header>
  );
}

function Sidebar({
  page,
  setPage,
  project,
  onNewProject,
}: {
  page: PageKey;
  setPage: (page: PageKey) => void;
  project: StudioProject;
  onNewProject: () => void;
}) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">
          <Activity size={18} strokeWidth={2.1} />
        </span>
        <div>
          <strong>MOTION FORGE</strong>
          <small>LOCAL MOTION STUDIO</small>
        </div>
      </div>
      <div className="workspace-tag">
        <span className="workspace-dot" /> WORKSPACE / 01
      </div>
      <button className="project-switch" onClick={() => setPage("studio")}>
        <span className="project-avatar">
          {project.title.charAt(0).toUpperCase()}
        </span>
        <span className="project-switch-copy">
          <b>{project.title}</b>
          <small>
            本地项目 <ChevronDown size={11} />
          </small>
        </span>
        <MoreHorizontal size={17} className="project-more" />
      </button>
      <div className="nav-label">
        制作空间 <span>SPACE</span>
      </div>
      <nav className="side-nav">
        {pages.map((item) => (
          <button
            key={item.id}
            className={`nav-item ${page === item.id ? "is-active" : ""}`}
            onClick={() => setPage(item.id)}
          >
            <StatusIcon icon={item.icon} size={16} />
            <span>{item.label}</span>
            <kbd>{item.number}</kbd>
          </button>
        ))}
      </nav>
      <button className="new-project-side" onClick={onNewProject}>
        <Plus size={15} />
        <span>新建项目</span>
        <span className="new-project-key">Alt N</span>
      </button>
      <div className="sidebar-bottom">
        <div className="storage-card">
          <div className="storage-card-top">
            <span>
              <ShieldCheck size={14} /> 隐私与存储
            </span>
            <span className="local-badge">LOCAL</span>
          </div>
          <p>素材保存在你的设备上，不会上传到外部服务。</p>
          <div className="storage-progress">
            <i />
          </div>
          <small>
            <span>此浏览器会话</span>
            <span>本机</span>
          </small>
        </div>
        <div className="sidebar-user">
          <div className="user-avatar">M</div>
          <div>
            <strong>本地工作区</strong>
            <small>免登录 · 本机保存</small>
          </div>
          <Settings2 size={16} />
        </div>
      </div>
    </aside>
  );
}

function Stat({
  icon,
  label,
  value,
  note,
  accent = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  note: string;
  accent?: boolean;
}) {
  return (
    <div className={`stat-card ${accent ? "stat-accent" : ""}`}>
      <div className="stat-top">
        {icon}
        <span>{label}</span>
        <MoreHorizontal size={15} />
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-note">{note}</div>
    </div>
  );
}

function shotProgress(shot: StudioShot, fps: number): number {
  return Math.min(100, Math.round((shot.range.duration / fps) * 100));
}

function StudioView({
  project,
  setProject,
  issues,
  setPage,
  pushToast,
  renderJob,
  onSave,
  onRender,
}: {
  project: StudioProject;
  setProject: (project: StudioProject) => void;
  issues: ProjectIssue[];
  setPage: (page: PageKey) => void;
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
  renderJob: RenderJob | null;
  onSave: () => void;
  onRender: () => void;
}) {
  const [selectedId, setSelectedId] = useState(project.shots[0]?.id ?? "");
  const [frame, setFrame] = useState(
    Math.min(20, project.format.durationFrames - 1),
  );
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const playerRef = useRef<PlayerRef>(null);
  const selected =
    project.shots.find((shot) => shot.id === selectedId) ?? project.shots[0];
  const duration = projectDurationSeconds(project);
  const warningCount = issues.filter(
    (issue) => issue.severity === "warning",
  ).length;
  const errorCount = issues.filter(
    (issue) => issue.severity === "error",
  ).length;
  const updateSelected = (patch: Partial<StudioShot>) => {
    if (!selected) return;
    const shots = project.shots.map((shot) => {
      if (shot.id === selected.id) return { ...shot, ...patch };
      if (
        patch.range &&
        selected.range.start === patch.range.start &&
        shot.range.start > selected.range.start
      )
        return {
          ...shot,
          range: {
            ...shot.range,
            start: Math.max(
              0,
              shot.range.start + patch.range.duration - selected.range.duration,
            ),
          },
        };
      return shot;
    });
    setProject({
      ...project,
      shots,
      format: {
        ...project.format,
        durationFrames: Math.max(
          ...shots.map((s) => s.range.start + s.range.duration),
        ),
      },
    });
  };
  const progressPercent = (frame / project.format.durationFrames) * 100;

  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    const updateFrame = ({ detail }: { detail: { frame: number } }) =>
      setFrame(detail.frame);
    const key = (event: KeyboardEvent) => {
      if (
        (event.target as HTMLElement)?.closest(
          "input,textarea,select,button,[contenteditable]",
        ) ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        document.querySelector(".modal-backdrop")
      )
        return;
      if (event.code === "Space") {
        event.preventDefault();
        player.toggle();
      }
      if (["ArrowLeft", "ArrowRight"].includes(event.code)) {
        event.preventDefault();
        player.pause();
        player.seekTo(
          Math.max(
            0,
            Math.min(
              project.format.durationFrames - 1,
              player.getCurrentFrame() + (event.code === "ArrowRight" ? 1 : -1),
            ),
          ),
        );
      }
    };
    window.addEventListener("keydown", key);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    player.addEventListener("frameupdate", updateFrame);
    player.addEventListener("play", onPlay);
    player.addEventListener("pause", onPause);
    player.addEventListener("ended", onPause);
    return () => {
      window.removeEventListener("keydown", key);
      player.removeEventListener("frameupdate", updateFrame);
      player.removeEventListener("play", onPlay);
      player.removeEventListener("pause", onPause);
      player.removeEventListener("ended", onPause);
    };
  }, [project.format.durationFrames]);

  return (
    <div className="page-content studio-page">
      <div className="project-intro-row">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-dot" /> {project.status.toUpperCase()}{" "}
            <span className="eyebrow-slash">/</span> {project.id.toUpperCase()}
          </div>
          <h2 className="page-title">
            {project.title}
            <span className="title-period">.</span>
          </h2>
          <p className="page-lede">{project.summary}</p>
        </div>
        <div className="intro-actions">
          <button className="text-link" onClick={() => setPage("reference")}>
            <ScanSearch size={14} /> 拆解参考片 <ArrowUpRight size={12} />
          </button>
          <button
            className="small-square-button"
            title="保存项目"
            onClick={onSave}
          >
            <Save size={15} />
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <Stat
          icon={<Film size={15} />}
          label="镜头数"
          value={String(project.shots.length).padStart(2, "0")}
          note="可独立调整的片段"
        />
        <Stat
          icon={<Clock3 size={15} />}
          label="成片时长"
          value={`${duration.toFixed(1)}s`}
          note={`${project.format.fps} FPS · ${project.format.width} × ${project.format.height}`}
        />
        <Stat
          icon={<AudioLines size={15} />}
          label="声音提示"
          value={String(
            project.shots.filter((shot) => shot.sfx.trim()).length,
          ).padStart(2, "0")}
          note="音效 · 旁白 · 留白"
        />
        <Stat
          icon={
            errorCount ? <CircleHelp size={15} /> : <BadgeCheck size={15} />
          }
          label="自检状态"
          value={
            errorCount
              ? `${errorCount} 个错误`
              : warningCount
                ? `${warningCount} 项提示`
                : "通过"
          }
          note={errorCount ? "先修正时间线错误" : "素材授权 · 镜头边界 · 字幕"}
          accent={!errorCount}
        />
      </div>

      <div className="studio-layout">
        <section className="studio-main-column">
          <div className="section-heading">
            <div>
              <span className="section-index">01</span>
              <h3>画面预览</h3>
              <span className="live-tag">
                <i /> {playing ? "PLAYING" : "FRAME PREVIEW"}
              </span>
            </div>
            <button className="text-link" onClick={onRender}>
              <Clapperboard size={13} /> 渲染成片
            </button>
          </div>
          <div className="player-shell">
            <div className="player-topline">
              <span>
                <i /> MOTION FORGE PLAYER
              </span>
              <span>
                {project.format.width} × {project.format.height} <i />{" "}
                {project.format.fps} FPS
              </span>
            </div>
            <div
              className="player-canvas-wrap"
              style={{
                aspectRatio: `${project.format.width}/${project.format.height}`,
              }}
            >
              <Player
                style={{ width: "100%", height: "100%" }}
                ref={playerRef}
                component={ForgeComposition}
                inputProps={{ project }}
                durationInFrames={project.format.durationFrames}
                fps={project.format.fps}
                compositionWidth={project.format.width}
                compositionHeight={project.format.height}
                controls={false}
                initialFrame={Math.min(20, project.format.durationFrames - 1)}
                moveToBeginningWhenEnded={false}
                spaceKeyToPlayOrPause={false}
                clickToPlay={false}
                doubleClickToFullscreen
              />
              <div className="player-overlay">
                <span className="preview-label">
                  <Eye size={11} /> LIVE COMPOSITION
                </span>
                <span className="frame-badge">
                  {formatTimecode(frame, project.format.fps)} <i>/</i>{" "}
                  {formatTimecode(
                    project.format.durationFrames,
                    project.format.fps,
                  )}
                </span>
              </div>
            </div>
            <div className="player-controls">
              <button
                className="play-button"
                onClick={() => {
                  if (!playerRef.current) return;
                  if (playing) playerRef.current.pause();
                  else playerRef.current.play();
                }}
                aria-label={playing ? "暂停" : "播放"}
              >
                {playing ? (
                  <Pause size={15} fill="currentColor" />
                ) : (
                  <Play size={15} fill="currentColor" />
                )}
              </button>
              <span className="timecode">
                {formatTimecode(frame, project.format.fps)} <i>/</i>{" "}
                {formatTimecode(
                  project.format.durationFrames,
                  project.format.fps,
                )}
              </span>
              <input
                className="scrub-range"
                type="range"
                min={0}
                max={project.format.durationFrames - 1}
                value={frame}
                style={
                  {
                    "--range-progress": `${progressPercent}%`,
                  } as React.CSSProperties
                }
                onChange={(event) => {
                  const next = Number(event.target.value);
                  setFrame(next);
                  playerRef.current?.seekTo(next);
                }}
                aria-label="拖动时间线预览"
              />
              <span className="fps-readout">{project.format.fps} FPS</span>
              <button
                className="player-icon-button"
                title={muted ? "开启声音" : "静音"}
                aria-pressed={muted}
                onClick={() => {
                  const p = playerRef.current;
                  if (!p) return;
                  if (muted) p.unmute();
                  else p.mute();
                  setMuted(!muted);
                }}
              >
                <VolumeIcon />
              </button>
            </div>
          </div>

          <div className="section-heading timeline-heading">
            <div>
              <span className="section-index">02</span>
              <h3>故事板</h3>
              <span className="subtle-meta">
                {project.shots.length} 个镜头 <i>/</i> {duration.toFixed(1)} 秒
              </span>
            </div>
            <div className="timeline-actions">
              <button
                className="icon-text-button"
                onClick={() => setPage("library")}
              >
                <Layers2 size={13} /> 选动效
              </button>
              <button
                className="icon-text-button icon-text-primary"
                onClick={() => {
                  const start = Math.max(
                    ...project.shots.map(
                      (shot) => shot.range.start + shot.range.duration,
                    ),
                  );
                  const recipe = motionRecipes.find(
                    (item) => item.id === "slow-push",
                  )!;
                  const id = `new-shot-${crypto.randomUUID().slice(0, 8)}`;
                  const shot: StudioShot = {
                    id,
                    title: "新的镜头",
                    scene: "custom",
                    range: { start, duration: 36 },
                    narration: "",
                    caption: "",
                    purpose: "为镜头补充叙事目标。",
                    visual: "描述观众将会看到什么。",
                    motion: recipe.description,
                    recipe: recipe.id,
                    sfx: "",
                    cues: [],
                  };
                  setProject({
                    ...project,
                    shots: [...project.shots, shot],
                    format: {
                      ...project.format,
                      durationFrames: Math.max(
                        project.format.durationFrames,
                        start + shot.range.duration,
                      ),
                    },
                  });
                  setSelectedId(id);
                }}
              >
                <Plus size={14} /> 新增镜头
              </button>
            </div>
          </div>
          <div className="timeline-ruler">
            <span>00:00</span>
            <span>{getTimeLabel(duration / 4)}</span>
            <span>{getTimeLabel(duration / 2)}</span>
            <span>{getTimeLabel(duration * 0.75)}</span>
            <span>{getTimeLabel(duration)}</span>
          </div>
          <div className="timeline-track-wrap">
            <div className="timeline-track-label">
              <span>V1</span>
              <Film size={12} />
            </div>
            <div
              className="timeline-track"
              style={
                {
                  "--project-duration": project.format.durationFrames,
                } as React.CSSProperties
              }
            >
              <div
                className="timeline-playhead"
                style={{ left: `${progressPercent}%` }}
              >
                <span />
              </div>
              {project.shots.map((shot, index) => {
                const left =
                  (shot.range.start / project.format.durationFrames) * 100;
                const width =
                  (shot.range.duration / project.format.durationFrames) * 100;
                return (
                  <button
                    key={shot.id}
                    className={`shot-clip clip-${index % 4} ${shot.id === selected?.id ? "is-selected" : ""}`}
                    style={{ left: `${left}%`, width: `${width}%` }}
                    onClick={() => {
                      setSelectedId(shot.id);
                      setFrame(shot.range.start);
                      playerRef.current?.seekTo(shot.range.start);
                    }}
                    title={`${shot.title} · ${formatTimecode(shot.range.start, project.format.fps)}`}
                  >
                    <span className="clip-index">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <strong>{shot.title}</strong>
                    <span className="clip-time">
                      {getTimeLabel(shot.range.duration / project.format.fps)}
                    </span>
                    <span className="clip-mini-lines">
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="timeline-track-wrap audio-track">
            <div className="timeline-track-label">
              <span>A1</span>
              <AudioLines size={12} />
            </div>
            <div className="audio-track-content">
              <div className="audio-wave">
                <span>♪</span>
                <div>
                  {Array.from(
                    { length: project.audio ? 72 : 0 },
                    (_, index) => (
                      <i
                        key={index}
                        style={{
                          height: `${5 + ((index * 37 + index * index * 13) % 19)}px`,
                        }}
                      />
                    ),
                  )}
                </div>
                <span>
                  {project.audio?.music
                    ? "配乐"
                    : project.audio?.narration
                      ? "旁白"
                      : "未加载音轨"}
                </span>
              </div>
              <span className="audio-track-note">
                {project.audio?.music ? "MUSIC ADDED" : "留白也是一种节奏"}
              </span>
            </div>
          </div>
          <div className="timeline-footer">
            <span>
              <i /> Ctrl + S 保存到本机
            </span>
            <span>
              <kbd>Space</kbd> 播放 / 暂停 <i /> <kbd>←</kbd> <kbd>→</kbd> 单帧{" "}
              <i /> <kbd>Ctrl S</kbd> 保存
            </span>
          </div>

          <section className="lower-grid">
            <div className="lower-card">
              <div className="lower-card-head">
                <div>
                  <span className="eyebrow">CREATIVE INTENT</span>
                  <h3>这支片子要表达</h3>
                </div>
                <Sparkles size={15} />
              </div>
              <p>{project.summary}</p>
              <div className="intent-tags">
                <span>单一主线</span>
                <span>真实操作</span>
                <span>结尾留白</span>
              </div>
            </div>
            <div className="lower-card asset-card">
              <div className="lower-card-head">
                <div>
                  <span className="eyebrow">MEDIA & RIGHTS</span>
                  <h3>素材与授权</h3>
                </div>
                <ShieldCheck size={15} />
              </div>
              <p>
                {project.assets.length
                  ? `${project.assets.length} 个素材条目已记录，建议逐项核实授权。`
                  : "还没有导入素材。先用原创占位画面完成节奏，再替换成核验过的文件。"}
              </p>
              <button
                className="inline-action"
                onClick={() => setPage("reference")}
              >
                查看素材入口 <ArrowRight size={13} />
              </button>
            </div>
          </section>
        </section>

        <aside className="inspector-column">
          <div className="section-heading inspector-heading">
            <div>
              <span className="section-index">03</span>
              <h3>镜头检查器</h3>
            </div>
          </div>
          {selected ? (
            <>
              <div className="inspector-shot-nav">
                <div className="inspector-shot-id">
                  <span>SHOT</span>
                  <b>
                    {String(project.shots.indexOf(selected) + 1).padStart(
                      2,
                      "0",
                    )}
                  </b>
                  <i>/</i>
                  <span>{String(project.shots.length).padStart(2, "0")}</span>
                </div>
                <div className="inspector-nav-buttons">
                  <button
                    title="上一个镜头"
                    onClick={() => {
                      const idx = project.shots.indexOf(selected);
                      const next = project.shots[Math.max(0, idx - 1)];
                      setSelectedId(next.id);
                      setFrame(next.range.start);
                      playerRef.current?.seekTo(next.range.start);
                    }}
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <button
                    title="下一个镜头"
                    onClick={() => {
                      const idx = project.shots.indexOf(selected);
                      const next =
                        project.shots[
                          Math.min(project.shots.length - 1, idx + 1)
                        ];
                      setSelectedId(next.id);
                      setFrame(next.range.start);
                      playerRef.current?.seekTo(next.range.start);
                    }}
                  >
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
              <label className="field-label">
                镜头名称
                <textarea
                  rows={2}
                  value={selected.title}
                  maxLength={70}
                  onChange={(event) =>
                    updateSelected({ title: event.target.value })
                  }
                />
              </label>
              <div className="field-row">
                <label className="field-label">
                  起始帧
                  <input
                    type="number"
                    min={0}
                    value={selected.range.start}
                    onChange={(event) =>
                      updateSelected({
                        range: {
                          ...selected.range,
                          start: Math.max(
                            0,
                            Math.min(
                              108000,
                              Math.floor(Number(event.target.value)),
                            ),
                          ),
                        },
                      })
                    }
                  />
                </label>
                <label className="field-label">
                  时长帧
                  <input
                    type="number"
                    min={1}
                    max={108000}
                    value={selected.range.duration}
                    onChange={(event) =>
                      updateSelected({
                        range: {
                          ...selected.range,
                          duration: Math.max(
                            1,
                            Math.min(
                              108000,
                              Math.floor(Number(event.target.value)),
                            ),
                          ),
                        },
                      })
                    }
                  />
                </label>
              </div>
              <div className="shot-range-readout">
                <Clock3 size={13} />
                <span>
                  {formatTimecode(selected.range.start, project.format.fps)}{" "}
                  <i>→</i>{" "}
                  {formatTimecode(
                    selected.range.start + selected.range.duration,
                    project.format.fps,
                  )}
                </span>
                <span className="range-duration">
                  {(selected.range.duration / project.format.fps).toFixed(2)}s
                </span>
              </div>
              <label className="field-label">
                字幕 / 屏幕文案
                <textarea
                  value={selected.caption}
                  maxLength={90}
                  rows={2}
                  onChange={(event) =>
                    updateSelected({ caption: event.target.value })
                  }
                  placeholder="字幕留白也请明确记录"
                />
              </label>
              <label className="field-label">
                画面说明
                <textarea
                  rows={2}
                  value={selected.visual}
                  maxLength={320}
                  onChange={(e) => updateSelected({ visual: e.target.value })}
                />
              </label>
              {selected.screen ? (
                <>
                  <label className="field-label">
                    画面布局
                    <select
                      value={selected.screen.layout}
                      onChange={(e) =>
                        updateSelected({
                          screen: {
                            ...selected.screen!,
                            layout: e.target.value as NonNullable<
                              StudioShot["screen"]
                            >["layout"],
                          },
                        })
                      }
                    >
                      {["side", "focus", "full", "brand"].map((k, i) => (
                        <option key={k} value={k}>
                          {["侧边", "聚焦", "全幅", "品牌"][i]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field-label">
                    推近倍率 {selected.screen.zoom}×
                    <input
                      type="range"
                      min={1}
                      max={3.5}
                      step={0.05}
                      value={selected.screen.zoom}
                      onChange={(e) =>
                        updateSelected({
                          screen: {
                            ...selected.screen!,
                            zoom: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </label>
                </>
              ) : (
                <label className="field-label">
                  动效
                  <select
                    value={selected.recipe}
                    onChange={(e) =>
                      updateSelected({
                        recipe: e.target.value,
                        motion: motionRecipes.find(
                          (i) => i.id === e.target.value,
                        )!.description,
                      })
                    }
                  >
                    {motionRecipes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="field-label">
                旁白
                <textarea
                  value={selected.narration}
                  maxLength={260}
                  rows={2}
                  onChange={(event) =>
                    updateSelected({ narration: event.target.value })
                  }
                  placeholder="本镜头听到什么"
                />
              </label>
              <label className="field-label">
                镜头意图
                <textarea
                  value={selected.purpose}
                  maxLength={240}
                  rows={2}
                  onChange={(event) =>
                    updateSelected({ purpose: event.target.value })
                  }
                />
              </label>
              <label className="field-label">
                动效说明
                <textarea
                  value={selected.motion}
                  maxLength={180}
                  rows={2}
                  onChange={(event) =>
                    updateSelected({ motion: event.target.value })
                  }
                />
              </label>
              <div className="inspector-recipe">
                <div className="recipe-icon">
                  <WandSparkles size={15} />
                </div>
                <div>
                  <span>动效配方</span>
                  <strong>
                    {motionRecipes.find(
                      (recipe) => recipe.id === selected.recipe,
                    )?.name ?? selected.recipe}
                  </strong>
                </div>
                <button
                  onClick={() => setPage("library")}
                  title="在动效库中替换"
                >
                  <ArrowUpRight size={14} />
                </button>
              </div>
              <label className="field-label sfx-field">
                <span>
                  <AudioLines size={12} /> 声音与节奏提示
                </span>
                <textarea
                  value={selected.sfx}
                  maxLength={100}
                  rows={2}
                  onChange={(event) =>
                    updateSelected({ sfx: event.target.value })
                  }
                  placeholder="写清声音意图，不必每个镜头都加音效"
                />
              </label>
              <div className="cue-card">
                <div className="cue-card-head">
                  <span>
                    <Activity size={13} /> 时间标记
                  </span>
                  <span>{selected.cues.length} CUES</span>
                </div>
                {selected.cues.length ? (
                  selected.cues.map((cue) => (
                    <div className="cue-row" key={`${cue.frame}-${cue.label}`}>
                      <span className={`cue-kind kind-${cue.kind}`}>
                        {cue.kind.toUpperCase()}
                      </span>
                      <span>{cue.label}</span>
                      <small>+{cue.frame}f</small>
                    </div>
                  ))
                ) : (
                  <p>给动作落点标记帧数，方便校对音效和转场。</p>
                )}
              </div>
              <div className="inspector-validation">
                <span className="validation-dot" />
                <span>
                  {shotProgress(selected, project.format.durationFrames)}%
                  的影片时长
                </span>
                <button onClick={() => setPage("review")}>
                  审阅 <ArrowRight size={12} />
                </button>
              </div>
              <Button
                variant="subtle"
                className="delete-shot-button"
                onClick={() => {
                  if (project.shots.length <= 1)
                    return pushToast({
                      tone: "warning",
                      title: "至少保留一个镜头",
                    });
                  const filtered = project.shots
                    .filter((shot) => shot.id !== selected.id)
                    .map((s) =>
                      s.range.start > selected.range.start
                        ? {
                            ...s,
                            range: {
                              ...s.range,
                              start: Math.max(
                                0,
                                s.range.start - selected.range.duration,
                              ),
                            },
                          }
                        : s,
                    );
                  const endFrame = Math.max(
                    ...filtered.map(
                      (shot) => shot.range.start + shot.range.duration,
                    ),
                  );
                  setProject({
                    ...project,
                    shots: filtered,
                    format: { ...project.format, durationFrames: endFrame },
                  });
                  setSelectedId(filtered[0].id);
                  playerRef.current?.seekTo(0);
                  pushToast({ tone: "success", title: "镜头已移除" });
                }}
              >
                <X size={13} /> 移除当前镜头
              </Button>
            </>
          ) : (
            <div className="empty-selection">
              选择时间线中的一个镜头来编辑。
            </div>
          )}
        </aside>
      </div>
      {renderJob?.status === "complete" && (
        <div className="render-success-banner">
          <span>
            <Check size={15} /> 成片已渲染
          </span>
          <a href={`/${renderJob.output}`} target="_blank" rel="noreferrer">
            打开 MP4 <ArrowUpRight size={12} />
          </a>
        </div>
      )}
      {renderJob?.status === "failed" && (
        <div className="render-error-banner">
          <span>渲染失败 · {renderJob.error}</span>
          <button onClick={() => onRender()}>
            再试一次 <ArrowRight size={12} />
          </button>
        </div>
      )}
      {errorCount > 0 && (
        <div className="issue-banner">
          <CircleHelp size={14} />
          <span>发现 {errorCount} 个时间线错误，需要修复后渲染。</span>
          <button onClick={() => setPage("review")}>
            查看 <ArrowRight size={12} />
          </button>
        </div>
      )}
    </div>
  );
}

function VolumeIcon() {
  return <Headphones size={15} />;
}

function LibraryView({
  project,
  setProject,
  pushToast,
}: {
  project: StudioProject;
  setProject: (project: StudioProject) => void;
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
}) {
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const categories = ["All", "Interface", "Type", "Camera", "Rhythm"];
  const filtered = motionRecipes.filter(
    (recipe) =>
      (category === "All" || recipe.category === category) &&
      `${recipe.name} ${recipe.description}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const addRecipe = (id: string) => {
    const recipe = motionRecipes.find((item) => item.id === id)!;
    const start = Math.max(
      ...project.shots.map((item) => item.range.start + item.range.duration),
    );
    const shot: StudioShot = {
      id: `shot-${crypto.randomUUID().slice(0, 8)}`,
      title: recipe.name,
      scene: "custom",
      range: { start, duration: Math.round(project.format.fps * 1.2) },
      narration: "",
      caption: "",
      purpose: "补充镜头意图。",
      visual: "说明画面中最重要的可见变化。",
      motion: recipe.description,
      recipe: id,
      sfx: "",
      cues: [],
    };
    setProject({
      ...project,
      shots: [...project.shots, shot],
      format: {
        ...project.format,
        durationFrames: Math.max(
          project.format.durationFrames,
          start + shot.range.duration,
        ),
      },
    });
    pushToast({ tone: "success", title: `${recipe.name} 已加入故事板` });
  };
  return (
    <div className="page-content library-page">
      <div className="project-intro-row">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-dot" /> MOTION VOCABULARY{" "}
            <span className="eyebrow-slash">/</span> {motionRecipes.length}{" "}
            RECIPES
          </div>
          <h2 className="page-title">
            动效库<span className="title-period">.</span>
          </h2>
          <p className="page-lede">
            一张卡片只解决一个问题。把好用的动作留下，把炫技留在故事之外。
          </p>
        </div>
        <div className="library-aside-note">
          <BookOpen size={14} />
          <span>配方描述意图与节奏，最终时值请依据内容调整。</span>
        </div>
      </div>
      <div className="library-toolbar">
        <div className="category-pills">
          {categories.map((item) => (
            <button
              key={item}
              className={item === category ? "is-active" : ""}
              onClick={() => setCategory(item)}
            >
              {item === "All" ? "全部" : item}
            </button>
          ))}
        </div>
        <label className="search-field">
          <ScanSearch size={15} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索动作与用途"
          />
        </label>
      </div>
      <div className="motion-grid">
        {filtered.map((recipe, index) => (
          <article className="motion-card" key={recipe.id}>
            <div className={`motion-card-art art-${recipe.icon}`}>
              <div className="art-grid" />
              {recipe.icon === "message" && (
                <div className="art-message">
                  <span />
                  <i />
                  <i />
                  <i />
                </div>
              )}
              {recipe.icon === "panel" && (
                <>
                  <div className="art-panel-small" />
                  <div className="art-panel-large">
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                </>
              )}
              {recipe.icon === "cursor" && (
                <>
                  <div className="art-chip" />
                  <MousePointer2
                    className="art-cursor"
                    size={30}
                    fill="currentColor"
                  />
                </>
              )}
              {recipe.icon === "rows" && (
                <div className="art-row-stack">
                  {[0, 1, 2, 3].map((row) => (
                    <i key={row} />
                  ))}
                </div>
              )}
              {recipe.icon === "count" && (
                <div className="art-number">
                  05<span>+</span>
                </div>
              )}
              {recipe.icon === "line" && (
                <>
                  <div className="art-line" />
                  <div className="art-title">
                    A clear
                    <br />
                    next step
                  </div>
                </>
              )}
              {recipe.icon === "camera" && (
                <div className="art-lens">
                  <div />
                  <i />
                </div>
              )}
              {recipe.icon === "pulse" && (
                <>
                  <div className="art-ring" />
                  <div className="art-pulse-dot" />
                </>
              )}
            </div>
            <div className="motion-card-content">
              <div className="motion-card-top">
                <span>{recipe.category.toUpperCase()}</span>
                <span>{recipe.duration}</span>
              </div>
              <h3>{recipe.name}</h3>
              <p>{recipe.description}</p>
              <div className="motion-usage">{recipe.usage}</div>
              <button onClick={() => addRecipe(recipe.id)}>
                <Plus size={14} /> 加入故事板{" "}
                <span>
                  <ArrowUpRight size={13} />
                </span>
              </button>
            </div>
            <span className="motion-card-index">
              {String(index + 1).padStart(2, "0")}
            </span>
          </article>
        ))}
      </div>
      <div className="library-note">
        <Sparkles size={14} />
        <span>
          每个动作都来自“观众现在需要看见什么”。在解释清楚之前，先不要添加第二个主运动。
        </span>
        <span>DESIGN NOTE / 01</span>
      </div>
    </div>
  );
}

function WelcomeLoading() {
  return (
    <div className="loading-shell">
      <span className="brand-mark">
        <Activity size={18} />
      </span>
      <span>正在打开本地项目</span>
      <LoaderCircle className="spin" size={15} />
    </div>
  );
}

export function App() {
  const [page, setPage] = useState<PageKey>("studio");
  const [project, setProject] = useState<StudioProject>(defaultProject);
  const [issues, setIssues] = useState<ProjectIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [files, setFiles] = useState<{ id: string; title: string }[]>([]);
  const [saveState, setSaveState] = useState("idle");
  const [renderJob, setRenderJob] = useState<RenderJob | null>(null);
  const [showNewProject, setShowNewProject] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = crypto.randomUUID();
    setToasts((current) => [...current, { ...toast, id }]);
    window.setTimeout(
      () => setToasts((current) => current.filter((item) => item.id !== id)),
      4200,
    );
  }, []);

  const acceptProject = useCallback((next: StudioProject) => {
    const inspected = inspectProject(next);
    setProject(next);
    setIssues(inspected.issues);
    setSaveState("idle");
    setRenderJob((old) =>
      old?.status === "rendering" || old?.status === "queued" ? old : null,
    );
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(location.search).get("project");
    const path = id
      ? `/api/project?id=${encodeURIComponent(id)}`
      : "/api/project";
    fetch(path)
      .then(async (response) => {
        if (!response.ok)
          throw Error("无法读取项目。请检查磁盘文件或切换项目。");
        const env = (await response.json()) as ProjectEnvelope;
        acceptProject(env.project);
        setSaveState("saved");
      })
      .catch((e: Error) => setLoadError(e.message))
      .finally(() => setLoading(false));
  }, [acceptProject]);
  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then(setFiles)
      .catch(() => {});
  }, [project.id, loading]);
  useEffect(() => {
    if (loading || saveState === "saved" || loadError) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [loading, saveState, loadError]);
  useEffect(() => {
    if (loading || loadError) return;
    document.title = `${project.title} · Motion Forge`;
  }, [project.title, loading, loadError]);

  useEffect(() => {
    if (!renderJob?.id || !["queued", "rendering"].includes(renderJob.status))
      return;
    const interval = window.setInterval(async () => {
      try {
        const response = await fetch(`/api/render/${renderJob.id}`);
        if (response.ok)
          setRenderJob({
            id: renderJob.id,
            ...((await response.json()) as Omit<RenderJob, "id">),
          });
        else if (response.status === 404)
          setRenderJob({
            id: renderJob.id,
            status: "failed",
            progress: 0,
            error: "服务已重启，请查看 out 目录",
          });
      } catch {
        /* Local renderer may be temporarily busy. */
      }
    }, 800);
    return () => window.clearInterval(interval);
  }, [renderJob?.id, renderJob?.status]);

  useEffect(() => {
    const inspected = inspectProject(project);
    setIssues(inspected.issues);
  }, [project]);

  useKeyboardShortcuts({
    onSave: () => void saveProject(),
    onNew: () => setShowNewProject(true),
    onPageChange: setPage,
  });

  const saveProject = useCallback(async () => {
    if (loading || loadError) return false;
    const inspected = inspectProject(project);
    setIssues(inspected.issues);
    if (
      !inspected.project ||
      inspected.issues.some((issue) => issue.severity === "error")
    ) {
      pushToast({
        tone: "warning",
        title: "请先修复项目错误",
        message: `${inspected.issues.filter((item) => item.severity === "error").length} 个问题阻止保存。`,
      });
      return;
    }
    setSaveState("saving");
    try {
      const response = await fetch("/api/project", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(project),
      });
      const result = (await response.json()) as {
        saved?: boolean;
        error?: string;
        issues?: ProjectIssue[];
      };
      if (!response.ok)
        throw new Error(result.error ?? "Could not save the project.");
      setSaveState("saved");
      if (result.issues) setIssues(result.issues);
      pushToast({
        tone: "success",
        title: "项目已保存在本机",
        message: "项目 JSON 写入 Motion Forge 的本地 projects/ 目录。",
      });
      return true;
    } catch (e) {
      setSaveState("idle");
      pushToast({
        tone: "warning",
        title: "保存失败，请先导出 JSON",
        message: String(e).slice(0, 150),
      });
      return false;
    }
  }, [project, pushToast, loading, loadError]);

  const createProject = useCallback(
    async (title: string, summary: string) => {
      if (saveState !== "saved" && !loadError && !(await saveProject())) return;
      const id = slugify(title);
      try {
        const response = await fetch("/api/project/new", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id,
            title,
            summary: summary || "A story in progress.",
          }),
        });
        const result = (await response.json()) as {
          project?: StudioProject;
          error?: string;
        };
        if (!response.ok || !result.project)
          throw new Error(result.error ?? "Could not create a local project.");
        acceptProject(result.project);
        setLoadError("");
        setSaveState("saved");
        history.replaceState(null, "", `?project=${result.project.id}`);
        setShowNewProject(false);
        setPage("studio");
        pushToast({
          tone: "success",
          title: "新项目已创建",
          message: "项目文件保存在本机的 projects/ 目录。",
        });
      } catch (error) {
        pushToast({
          tone: "warning",
          title: "无法创建项目",
          message:
            error instanceof Error
              ? error.message
              : "请确认本地工作台正在运行。",
        });
      }
    },
    [acceptProject, pushToast, saveProject, saveState, loadError],
  );

  const exportProject = useCallback(() => {
    const blob = new Blob([`${JSON.stringify(project, null, 2)}\n`], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${project.id}.motion-forge.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    pushToast({ tone: "success", title: "项目 JSON 已导出" });
  }, [project, pushToast, loading, loadError]);

  const importProject = useCallback(
    async (file: File) => {
      try {
        if (saveState !== "saved" && !loadError && !(await saveProject()))
          return;
        const parsed = StudioProjectSchema.parse(JSON.parse(await file.text()));
        const inspected = inspectProject(parsed);
        if (inspected.issues.some((issue) => issue.severity === "error"))
          throw new Error(
            inspected.issues[0]?.message ?? "修复项目错误后再导入。",
          );
        try {
          const response = await fetch("/api/project/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(parsed),
          });
          const result = (await response.json()) as ProjectEnvelope & {
            error?: string;
          };
          if (!response.ok)
            throw new Error(
              result.error ?? "Could not save the imported project locally.",
            );
          acceptProject(result.project);
          setLoadError("");
          setSaveState("saved");
          history.replaceState(null, "", `?project=${result.project.id}`);

          pushToast({
            tone: "success",
            title: "项目已导入到本机",
            message: `独立副本保存在 projects/${result.project.id}/。`,
          });
        } catch (error) {
          if (!(error instanceof TypeError)) throw error;
          throw new Error("导入失败，请检查本机服务");
        }
      } catch (error) {
        pushToast({
          tone: "warning",
          title: "无法读取项目文件",
          message:
            error instanceof Error
              ? error.message
              : "JSON 结构不符合 Motion Forge 项目格式。",
        });
      }
    },
    [acceptProject, pushToast, saveProject, saveState, loadError],
  );

  const startRender = useCallback(async () => {
    if (loading || loadError) return false;
    const inspected = inspectProject(project);
    setIssues(inspected.issues);
    if (
      !inspected.project ||
      inspected.issues.some((issue) => issue.severity === "error")
    ) {
      setPage("review");
      pushToast({
        tone: "warning",
        title: "先修复项目错误",
        message: "成片时长、镜头边界或动效标记存在冲突。",
      });
      return;
    }
    if (!(await saveProject())) return;
    setRenderJob({ id: "", status: "queued", progress: 0 });
    try {
      const response = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(project),
      });
      const result = (await response.json()) as RenderJob & { error?: string };
      if (!response.ok)
        throw new Error(result.error ?? "Could not start the renderer.");
      setRenderJob(result);
      pushToast({
        tone: "success",
        title: "Remotion 渲染已开始",
        message: "渲染进度在播放器上方显示，文件会保存在本机 out/。",
      });
    } catch (error) {
      setRenderJob(null);
      pushToast({
        tone: "warning",
        title: "渲染没有启动",
        message: error instanceof Error ? error.message : "启动失败。",
      });
    }
  }, [project, pushToast, saveProject, loading, loadError]);

  return (
    <div className="app-shell">
      <Sidebar
        page={page}
        setPage={setPage}
        project={project}
        onNewProject={() => setShowNewProject(true)}
      />
      <main className="main-shell">
        <Header
          page={page}
          project={project}
          saveState={saveState}
          renderJob={renderJob}
          onSave={() => void saveProject()}
          onExport={exportProject}
          onImport={(file) => void importProject(file)}
          onRender={() => void startRender()}
          onNewProject={() => setShowNewProject(true)}
        />
        <div className="main-scroll">
          <div className="file-bar">
            <label>
              本机项目{" "}
              <select
                aria-label="切换项目"
                value={project.id}
                onChange={(e) => {
                  location.search = `?project=${e.target.value}`;
                }}
              >
                {files.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
            <Button onClick={() => setShowNewProject(true)}>＋ 新建</Button>
            {renderJob?.status === "complete" && (
              <a href={`/${renderJob.output}`} target="_blank" rel="noreferrer">
                打开导出的 MP4 ↗
              </a>
            )}
            {renderJob?.status === "failed" && (
              <span role="alert">{renderJob.error?.slice(0, 135)}</span>
            )}
          </div>
          {loadError ? (
            <p role="alert">{loadError}</p>
          ) : loading ? (
            <WelcomeLoading />
          ) : page === "reference" ? (
            <ReferenceView project={project} pushToast={pushToast} />
          ) : page === "review" ? (
            <ReviewView
              project={project}
              issues={issues}
              pushToast={pushToast}
            />
          ) : page === "library" ? (
            <LibraryView
              project={project}
              setProject={acceptProject}
              pushToast={pushToast}
            />
          ) : (
            <StudioView
              key={project.id}
              project={project}
              setProject={acceptProject}
              issues={issues}
              setPage={setPage}
              pushToast={pushToast}
              renderJob={renderJob}
              onSave={() => void saveProject()}
              onRender={() => void startRender()}
            />
          )}
        </div>
      </main>
      {showNewProject && (
        <ProjectModal
          onClose={() => setShowNewProject(false)}
          onCreate={(title, summary) => void createProject(title, summary)}
        />
      )}
      <ToastStack toasts={toasts} />
    </div>
  );
}
