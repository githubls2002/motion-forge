import {
  ArrowDownToLine,
  ArrowUpRight,
  Camera,
  Check,
  ChevronDown,
  Clapperboard,
  Copy,
  FileVideo2,
  FolderLock,
  Frame,
  LoaderCircle,
  MessageCircleMore,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { StudioProject } from "../schema/project";
import { captureContactSheet, type CapturedFrame } from "../lib/contact-sheet";
import { copyText, downloadText } from "./utils";
import type { ToastMessage } from "./ToastStack";

const referencePrompt = (project: StudioProject, frameCount: number) =>
  `Analyze the attached reference video as a motion designer. Use the contact sheet for navigation, then watch the video continuously before describing timing or continuity. Treat every timestamp as evidence, and mark uncertain observations as unverified. Do not imitate protected logos, exact copy, or private data.\n\nProject intent\n${project.summary}\n\nProject format\n${project.format.width}x${project.format.height} at ${project.format.fps} fps\n\nReturn a concise JSON shot list with: start and end timecodes, visible action, camera/motion, transition, on-screen text, audio cue, narrative purpose, and confidence. The contact sheet currently contains ${frameCount} frames. Do not invent actions that are not visible. Flag any issue with an exact timestamp.\n`;

function formatSeconds(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const whole = Math.floor(seconds % 60);
  const milliseconds = Math.floor((seconds % 1) * 1000);
  return `${String(minutes).padStart(2, "0")}:${String(whole).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`;
}

export function ReferenceView({
  project,
  pushToast,
}: {
  project: StudioProject;
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [sheetUrl, setSheetUrl] = useState("");
  const [frames, setFrames] = useState<CapturedFrame[]>([]);
  const [duration, setDuration] = useState(0);
  const [busy, setBusy] = useState(false);
  const [interval, setInterval] = useState(2);
  const [activeTime, setActiveTime] = useState(0);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(
    () => () => {
      if (sheetUrl) URL.revokeObjectURL(sheetUrl);
    },
    [sheetUrl],
  );

  const pickFile = (selected: File | undefined) => {
    if (busy || !selected) return;
    if (!selected.type.startsWith("video/")) {
      pushToast({
        tone: "warning",
        title: "请选择视频文件",
        message: "参考素材只会在本机浏览器读取。",
      });
      return;
    }
    setFile(selected);
    setFrames([]);
    setDuration(0);
    if (sheetUrl) URL.revokeObjectURL(sheetUrl);
    setSheetUrl("");
  };

  const generateSheet = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const result = await captureContactSheet(file, {
        intervalSeconds: interval,
        maxFrames: 30,
        columns: 5,
      });
      setFrames(result.frames);
      setDuration(result.duration);
      if (sheetUrl) URL.revokeObjectURL(sheetUrl);
      setSheetUrl(URL.createObjectURL(result.blob));
      pushToast({
        tone: "success",
        title: "参考片已生成抽帧索引",
        message: `${result.frames.length} 帧 · ${formatSeconds(result.duration)} · 仅在本机处理`,
      });
    } catch (error) {
      pushToast({
        tone: "warning",
        title: "抽帧失败",
        message:
          error instanceof Error ? error.message : "无法读取这个视频格式。",
      });
    } finally {
      setBusy(false);
    }
  };

  const copyPrompt = async () => {
    try {
      await copyText(referencePrompt(project, frames.length));
      pushToast({
        tone: "success",
        title: "拆解提示词已复制",
        message: "将提示词和导出的 contact sheet 一起交给视频理解模型。",
      });
    } catch {
      downloadText(
        "motion-forge-reference-prompt.md",
        referencePrompt(project, frames.length),
        "text/markdown",
      );
      pushToast({
        tone: "info",
        title: "提示词已下载",
        message: "浏览器剪贴板不可用，已改为下载 Markdown。",
      });
    }
  };

  const exportFrames = () => {
    const notes = {
      schemaVersion: 1,
      sourceFile: file?.name,
      durationSeconds: duration,
      requestedIntervalSeconds: interval,
      createdLocallyAt: new Date().toISOString(),
      frames: frames.map((frame, index) => ({
        id: `reference-${String(index + 1).padStart(2, "0")}`,
        timecode: formatSeconds(frame.seconds),
        seconds: frame.seconds,
        note: "Add your visual observation here.",
      })),
    };
    downloadText(
      `${project.id}-reference-index.json`,
      `${JSON.stringify(notes, null, 2)}\n`,
      "application/json",
    );
    pushToast({ tone: "success", title: "时间索引已导出" });
  };

  return (
    <div className="page-content reference-page">
      <div className="project-intro-row">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-dot" /> REFERENCE LAB{" "}
            <span className="eyebrow-slash">/</span> LOCAL ANALYSIS
          </div>
          <h2 className="page-title">
            先看清，再创作<span className="title-period">.</span>
          </h2>
          <p className="page-lede">
            把视频抽成可引用的镜头索引。生成的图像只在此浏览器处理，你决定是否导出。
          </p>
        </div>
        <div className="local-only-pill">
          <FolderLock size={14} />
          <span>LOCAL ONLY</span>
          <span className="local-pill-dot" />
        </div>
      </div>

      <div className="reference-grid">
        <section className="reference-main-card">
          <div className="reference-card-head">
            <div>
              <span className="eyebrow">01 / SOURCE VIDEO</span>
              <h3>导入一条参考片</h3>
            </div>
            <span className="supported-formats">MP4 · MOV · WEBM</span>
          </div>
          {!file ? (
            <button
              className="reference-dropzone"
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                pickFile(event.dataTransfer.files[0]);
              }}
            >
              <span className="drop-icon">
                <Upload size={18} />
              </span>
              <strong>拖入视频，或从本机选取</strong>
              <small>视频留在浏览器本地，不会上传</small>
              <span className="drop-button">
                选取视频 <ArrowUpRight size={12} />
              </span>
            </button>
          ) : (
            <div className="reference-preview-wrap">
              <video
                src={videoUrl}
                controls
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                onTimeUpdate={(event) =>
                  setActiveTime(event.currentTarget.currentTime)
                }
              />
              <div className="reference-video-meta">
                <span>
                  <FileVideo2 size={14} /> {file.name}
                </span>
                <span>
                  {duration ? formatSeconds(duration) : "加载元数据中"}
                </span>
                <button
                  onClick={() => {
                    setFile(null);
                    setFrames([]);
                    setDuration(0);
                    if (sheetUrl) URL.revokeObjectURL(sheetUrl);
                    setSheetUrl("");
                  }}
                  disabled={busy}
                  title="移除视频"
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="video/*"
            hidden
            onChange={(event) => pickFile(event.target.files?.[0])}
          />
          <div className="extract-toolbar">
            <div className="extract-setting">
              <span>平均间距约</span>
              <select
                value={interval}
                onChange={(event) => setInterval(Number(event.target.value))}
              >
                <option value={1}>每 1 秒</option>
                <option value={2}>每 2 秒</option>
                <option value={3}>每 3 秒</option>
                <option value={5}>每 5 秒</option>
                <option value={8}>每 8 秒</option>
              </select>
            </div>
            <span className="extract-estimate">
              最多 30 帧 · 适合短片预分析
            </span>
            <button
              className="button button-primary"
              disabled={!file || busy}
              onClick={() => void generateSheet()}
            >
              {busy ? (
                <LoaderCircle className="spin" size={14} />
              ) : (
                <Camera size={14} />
              )}
              {busy ? "正在本地抽帧" : "生成镜头索引"}
            </button>
          </div>
          {sheetUrl && (
            <div className="contact-sheet-result">
              <div className="contact-sheet-head">
                <div>
                  <span className="eyebrow">02 / CONTACT SHEET</span>
                  <h3>镜头缩略图</h3>
                </div>
                <div className="contact-sheet-actions">
                  <button className="icon-text-button" onClick={copyPrompt}>
                    <Copy size={13} /> 复制 AI 拆解提示词
                  </button>
                  <button className="icon-text-button" onClick={exportFrames}>
                    <ArrowDownToLine size={13} /> 导出时间索引
                  </button>
                  <a
                    className="icon-text-button"
                    href={sheetUrl}
                    download={`${project.id}-contact-sheet.png`}
                  >
                    <ArrowDownToLine size={13} /> 保存长图
                  </a>
                </div>
              </div>
              <a
                className="contact-sheet-image-link"
                href={sheetUrl}
                target="_blank"
                rel="noreferrer"
              >
                <img src={sheetUrl} alt="由本地参考视频生成的镜头联系表" />
              </a>
              <div className="frame-index-grid">
                {frames.map((frame, index) => (
                  <button
                    className={`frame-index-item ${Math.abs(frame.seconds - activeTime) < interval * 0.65 ? "is-current" : ""}`}
                    key={index}
                    onClick={() => {
                      const video = document.querySelector<HTMLVideoElement>(
                        ".reference-preview-wrap video",
                      );
                      if (video) {
                        video.currentTime = frame.seconds;
                        video.pause();
                      }
                    }}
                  >
                    <img
                      src={frame.dataUrl}
                      alt={`参考视频 ${formatSeconds(frame.seconds)} 画面`}
                      loading="lazy"
                    />
                    <span>
                      <b>{String(index + 1).padStart(2, "0")}</b>
                      {formatSeconds(frame.seconds)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {file && !sheetUrl && (
            <div className="local-processing-note">
              <Sparkles size={14} />
              <span>
                抽帧只在浏览器内存中进行。导出的镜头索引包含时间码，不包含源视频。
              </span>
            </div>
          )}
        </section>

        <aside className="reference-side-column">
          <div className="reference-side-card reference-workflow-card">
            <span className="eyebrow">A GOOD REFERENCE SESSION</span>
            <h3>四步把“喜欢”变成设计线索</h3>
            <ol>
              <li>
                <span>01</span>
                <div>
                  <b>先完整观看</b>
                  <small>记下情绪、视线落点和节奏变化。</small>
                </div>
                <Check size={13} />
              </li>
              <li>
                <span>02</span>
                <div>
                  <b>找出动作因果</b>
                  <small>一段运动解决一个画面问题。</small>
                </div>
                <ChevronDown size={13} />
              </li>
              <li>
                <span>03</span>
                <div>
                  <b>标记证据时间</b>
                  <small>记录起止、转场和停留。</small>
                </div>
                <ChevronDown size={13} />
              </li>
              <li>
                <span>04</span>
                <div>
                  <b>换成自己的视觉语言</b>
                  <small>参考结构和节奏，不搬用标识或文案。</small>
                </div>
                <ChevronDown size={13} />
              </li>
            </ol>
            <div className="workflow-footer">
              <ShieldCheck size={13} /> 抽帧结果不含外部请求
            </div>
          </div>
          <div className="reference-side-card reference-task-card">
            <span className="eyebrow">CURRENT PROJECT</span>
            <h3>{project.title}</h3>
            <p>{project.summary}</p>
            <div className="reference-task-stats">
              <span>
                <Clapperboard size={13} /> {project.shots.length} 个镜头草稿
              </span>
              <span>
                <Frame size={13} /> {project.format.fps} 帧 / 秒
              </span>
            </div>
            <button className="inline-action" onClick={copyPrompt}>
              <MessageCircleMore size={13} /> 生成拆解提示词{" "}
              <ArrowUpRight size={11} />
            </button>
          </div>
          <div className="privacy-card">
            <ShieldCheck size={15} />
            <div>
              <b>不自动上传</b>
              <p>
                项目没有模型
                API，也不会调用云端抽帧。复制提示词后，由你选择是否把视频或联系表交给
                AI。
              </p>
            </div>
          </div>
        </aside>
      </div>

      {frames.length > 0 && (
        <div className="reference-result-footer">
          <span>
            <Check size={14} /> 已为 <b>{file?.name}</b> 创建 {frames.length}{" "}
            个可定位画面
          </span>
          <span>
            视频时长 {formatSeconds(duration)} · 播放头{" "}
            {formatSeconds(activeTime)}
          </span>
        </div>
      )}
    </div>
  );
}
