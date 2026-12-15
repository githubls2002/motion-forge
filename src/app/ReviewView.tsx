import {
  AlertTriangle,
  ArrowDownToLine,
  BadgeCheck,
  Check,
  CircleHelp,
  ClipboardCheck,
  Copy,
  Eye,
  FileCheck2,
  FileVideo2,
  Film,
  ListChecks,
  LoaderCircle,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { captureContactSheet } from "../lib/contact-sheet";
import {
  formatTimecode,
  type ProjectIssue,
  type StudioProject,
} from "../schema/project";
import { ReviewReportSchema, type ReviewReport } from "../review/report";
import { copyText, downloadText } from "./utils";
import type { ToastMessage } from "./ToastStack";

const reviewPrompt = (project: StudioProject) =>
  `Review the attached finished video continuously from start to end. Inspect motion, timing, typography, narrative clarity, audio, transitions, product truth and data safety. Use the contact sheet for navigation only. Watch the video itself before making a finding. Return only valid JSON matching the schema below. Every finding must cite an exact MM:SS.mmm timecode and frame. State uncertainty as an unverified check. Do not invent intent or praise; recommend a specific correction for each issue.\n\nProject: ${project.title}\nIntent: ${project.summary}\nFormat: ${project.format.width}x${project.format.height}, ${project.format.fps} fps, ${project.format.durationFrames} frames\n\nExpected shots:\n${project.shots.map((shot, index) => `${String(index + 1).padStart(2, "0")} ${shot.title} | ${shot.range.start}-${shot.range.start + shot.range.duration}f | ${shot.purpose} | Motion: ${shot.motion} | Caption: ${shot.caption || "(intentional silence; verify)"}`).join("\n")}\n\nSchema:\n${JSON.stringify({ schemaVersion: 1, projectId: project.id, reviewedAt: "ISO-8601", verdict: "pass | revise | blocked", summary: "evidence-based summary", findings: [{ id: "finding-01", timecode: "00:02.400", frame: 72, severity: "note | minor | major | blocker", category: "story | continuity | motion | type | audio | product | safety", observation: "what is visibly or audibly wrong", recommendation: "one actionable correction" }], checks: [{ id: "continuous-playback", label: "Watched full video continuously", status: "pass | issue | unverified", evidence: "what was checked" }] }, null, 2)}\n`;

type ManualCheck = {
  id: string;
  label: string;
  detail: string;
  state: "pass" | "note" | "unverified";
};

export function ReviewView({
  project,
  issues,
  pushToast,
}: {
  project: StudioProject;
  issues: ProjectIssue[];
  pushToast: (toast: Omit<ToastMessage, "id">) => void;
}) {
  const reportInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<ReviewReport | null>(null);
  const [videoName, setVideoName] = useState("");
  const [film, setFilm] = useState<File | null>(null);
  const [filmUrl, setFilmUrl] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!film) return;
    const url = URL.createObjectURL(film);
    setFilmUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [film]);
  const [contactSheet, setContactSheet] = useState<Blob | null>(null);
  const [contactSheetUrl, setContactSheetUrl] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!contactSheet) {
      setContactSheetUrl("");
      return;
    }
    const url = URL.createObjectURL(contactSheet);
    setContactSheetUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [contactSheet]);

  const checks: ManualCheck[] = [
    {
      id: "timeline",
      label: "镜头时间没有重叠",
      detail: "检查主时间线、转场和结尾余量。",
      state: issues.some((item) => item.code === "SHOT_OVERLAP")
        ? "note"
        : "pass",
    },
    {
      id: "frames",
      label: "帧级节奏与成片一致",
      detail: "用完整视频核对动作、停留与音画同步。",
      state: "unverified",
    },
    {
      id: "story",
      label: "每一镜只承担一个叙事任务",
      detail: "对照创意意图与实际观看路径。",
      state: "unverified",
    },
    {
      id: "type",
      label: "字幕可读并留有阅读时间",
      detail: "检查安全区、对比度和字卡停留。",
      state: "unverified",
    },
    {
      id: "audio",
      label: "旁白、音乐与音效不相互遮盖",
      detail: "从头播放最终混音并检查响度。",
      state: "unverified",
    },
    {
      id: "rights",
      label: "素材来源字段已填写",
      detail: "核实来源、用途许可、品牌和个人信息。",
      state: !project.assets.length
        ? "unverified"
        : project.assets.every((asset) => asset.license.trim())
          ? "pass"
          : "note",
    },
  ];
  const errorCount = issues.filter((item) => item.severity === "error").length;
  const warningCount = issues.filter(
    (item) => item.severity === "warning",
  ).length;

  const importReport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = ReviewReportSchema.parse(JSON.parse(await file.text()));
      if (parsed.projectId !== project.id) throw Error("报告与当前项目不匹配");
      const invalidEvidence = parsed.findings.find(
        (finding) =>
          finding.frame >= project.format.durationFrames ||
          formatTimecode(finding.frame, project.format.fps) !==
            finding.timecode,
      );
      if (invalidEvidence)
        throw new Error(
          `帧证据 ${invalidEvidence.id} 的时间码与帧率不一致，或超出项目时长。`,
        );
      setReport(parsed);
      pushToast({
        tone: parsed.projectId === project.id ? "success" : "warning",
        title: "审片报告已载入",
        message:
          parsed.projectId === project.id
            ? `${parsed.findings.length} 条发现 · ${parsed.verdict}`
            : `报告来自项目 ${parsed.projectId}，请核实是否匹配当前成片。`,
      });
    } catch (error) {
      pushToast({
        tone: "warning",
        title: "报告格式无法识别",
        message:
          error instanceof Error
            ? error.message
            : "检查 JSON 文件是否符合审片报告结构。",
      });
    }
  };

  const analyzeVideo = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setFilm(file);
    setContactSheet(null);
    setVideoName(file.name);
    try {
      const result = await captureContactSheet(file, {
        intervalSeconds: 3,
        maxFrames: 24,
        columns: 4,
      });
      setContactSheet(result.blob);
      pushToast({
        tone: "success",
        title: "成片联系表已生成",
        message: "播放完整视频并对照时间码，然后导入 AI 返回的 JSON 报告。",
      });
    } catch (error) {
      pushToast({
        tone: "warning",
        title: "无法读取成片",
        message: error instanceof Error ? error.message : "无法解码这个视频。",
      });
    } finally {
      setBusy(false);
    }
  };

  const copyPrompt = async () => {
    try {
      await copyText(reviewPrompt(project));
      pushToast({
        tone: "success",
        title: "审片提示词已复制",
        message: "将提示词和 MP4 一起交给视频理解模型。",
      });
    } catch {
      downloadText(
        `${project.id}-review-prompt.md`,
        reviewPrompt(project),
        "text/markdown",
      );
      pushToast({
        tone: "info",
        title: "审片提示词已下载",
        message: "浏览器剪贴板不可用，已改为下载 Markdown。",
      });
    }
  };

  const exportContactSheet = () => {
    if (!contactSheet) return;
    const url = URL.createObjectURL(contactSheet);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${project.id}-review-contact-sheet.png`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  return (
    <div className="page-content review-page">
      <div className="project-intro-row">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-dot" /> QUALITY CONTROL{" "}
            <span className="eyebrow-slash">/</span> EVIDENCE FIRST
          </div>
          <h2 className="page-title">
            交付前，看完它<span className="title-period">.</span>
          </h2>
          <p className="page-lede">
            截图能证明某一帧，连续播放才能发现动作、节奏和声音的问题。
          </p>
        </div>
        <label className="report-import-button">
          <input
            ref={reportInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(event) => void importReport(event.target.files?.[0])}
          />
          <ClipboardCheck size={14} /> 导入审片报告
        </label>
      </div>

      <div className="review-top-grid">
        <section className="review-score-card">
          <div className="score-card-orbit">
            <div className="score-core">
              <span>
                {errorCount ? String(errorCount).padStart(2, "0") : "OK"}
              </span>
              <small>{errorCount ? "ERRORS" : "TIMELINE"}</small>
            </div>
          </div>
          <div className="score-copy">
            <span className="eyebrow">STATIC PROJECT CHECK</span>
            <h3>
              {errorCount
                ? "时间线需要修正"
                : warningCount
                  ? "时间线可继续，仍有提示"
                  : "结构检查通过"}
            </h3>
            <p>
              {errorCount
                ? `${errorCount} 个错误会阻止本地渲染。`
                : "镜头边界、时间码和项目结构已完成静态检查。"}{" "}
              连续播放、音频表现和实际授权需要查看成片与素材。
            </p>
            <div className="score-counts">
              <span className="count-pass">
                <Check size={12} />{" "}
                {checks.filter((check) => check.state === "pass").length} 结构项
              </span>
              <span className="count-note">
                <AlertTriangle size={12} /> {warningCount} 提示
              </span>
              <span>
                <CircleHelp size={12} />{" "}
                {checks.filter((check) => check.state === "unverified").length}{" "}
                项待验证
              </span>
            </div>
          </div>
        </section>
        <section className="review-action-card">
          <div className="review-action-icon">
            <Eye size={16} />
          </div>
          <span className="eyebrow">CONTINUOUS PLAYBACK</span>
          <h3>把成片交给观众的视角</h3>
          <p>
            选取 MP4 后，本机会生成联系表。复制审片指令，再将完整视频交给 AI
            连续观看。
          </p>
          <input
            ref={videoInput}
            type="file"
            accept="video/*"
            hidden
            onChange={(event) => void analyzeVideo(event.target.files?.[0])}
          />
          <div className="review-action-buttons">
            <button
              className="button button-subtle"
              onClick={() => videoInput.current?.click()}
              disabled={busy}
            >
              {busy ? (
                <LoaderCircle size={14} className="spin" />
              ) : (
                <Upload size={14} />
              )}{" "}
              {busy ? "正在生成" : videoName ? "更换 MP4" : "选择本地 MP4"}
            </button>
            <button
              className="button button-primary"
              onClick={() => void copyPrompt()}
            >
              <Copy size={13} /> 复制审片指令
            </button>
          </div>
          {videoName && (
            <span className="review-upload-note">
              <ShieldCheck size={12} /> {videoName} · 本地抽帧，没有上传
            </span>
          )}
        </section>
      </div>

      {filmUrl && (
        <video
          ref={video}
          aria-label="成片播放"
          style={{ width: "100%", maxHeight: "62vh", background: "black" }}
          controls
          src={filmUrl}
        />
      )}
      {contactSheet && (
        <div className="review-contact-sheet">
          <div>
            <span>
              <FileVideo2 size={13} /> {videoName}
            </span>
            <button onClick={exportContactSheet}>
              <ArrowDownToLine size={13} /> 保存联系表
            </button>
          </div>
          <img src={contactSheetUrl} alt="用于审片导航的本地联系表" />
        </div>
      )}

      <div className="review-check-layout">
        <section className="review-checklist-card">
          <div className="section-heading">
            <div>
              <span className="section-index">01</span>
              <h3>交付检查清单</h3>
              <span className="subtle-meta">
                {checks.filter((check) => check.state === "unverified").length}{" "}
                项待观看
              </span>
            </div>
            <span className="checklist-label">
              <ListChecks size={13} /> REVIEW MAP
            </span>
          </div>
          <div className="review-check-list">
            {checks.map((check, index) => (
              <div className="review-check-row" key={check.id}>
                <span className={`check-state state-${check.state}`}>
                  {check.state === "pass" ? (
                    <Check size={13} />
                  ) : check.state === "note" ? (
                    <AlertTriangle size={13} />
                  ) : (
                    <span>{String(index + 1).padStart(2, "0")}</span>
                  )}
                </span>
                <div>
                  <b>{check.label}</b>
                  <small>{check.detail}</small>
                </div>
                <span
                  className={`check-state-label state-label-${check.state}`}
                >
                  {check.state === "pass"
                    ? "结构通过"
                    : check.state === "note"
                      ? "需处理"
                      : "未验证"}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="timeline-audit-card">
          <div className="section-heading">
            <div>
              <span className="section-index">02</span>
              <h3>镜头覆盖图</h3>
            </div>
            <span className="audit-duration">
              <Film size={12} /> {project.format.durationFrames}f /{" "}
              {project.format.fps}fps
            </span>
          </div>
          <div className="audit-track">
            {project.shots.map((shot, index) => (
              <div
                key={shot.id}
                className={`audit-shot audit-${index % 4}`}
                style={{ flex: shot.range.duration }}
              >
                <span>{String(index + 1).padStart(2, "0")}</span>
                <strong>{shot.title}</strong>
                <small>{shot.range.duration}f</small>
              </div>
            ))}
          </div>
          <div className="audit-time-labels">
            <span>00:00.000</span>
            <span>
              {(project.format.durationFrames / project.format.fps).toFixed(2)}{" "}
              sec
            </span>
          </div>
          <div className="audit-legend">
            <span>
              <i /> 时长已配置
            </span>
            <span>
              <i /> 素材授权需核对
            </span>
            <span>
              <i /> 成片连续播放未确认
            </span>
          </div>
          <button
            className="text-link audit-detail-link"
            onClick={() =>
              downloadText(
                `${project.id}-review-prompt.md`,
                reviewPrompt(project),
                "text/markdown",
              )
            }
          >
            <FileCheck2 size={13} /> 下载完整审片说明{" "}
            <ArrowDownToLine size={12} />
          </button>
        </section>
      </div>

      <div className="project-issue-list">
        <div className="issue-list-head">
          <div>
            <span className="eyebrow">PROJECT STRUCTURE</span>
            <h3>校验发现</h3>
          </div>
          <span>
            {issues.length === 0 ? "无结构问题" : `${issues.length} 项`}
          </span>
        </div>
        {issues.length === 0 ? (
          <div className="no-issues">
            <BadgeCheck size={15} />
            <span>时间线结构没有错误或缺失信息。</span>
          </div>
        ) : (
          issues.map((issue, index) => (
            <div
              className={`project-issue-row issue-${issue.severity}`}
              key={`${issue.code}-${index}`}
            >
              <span className="issue-code">{issue.code}</span>
              <span>{issue.message}</span>
              <small>{issue.path}</small>
            </div>
          ))
        )}
      </div>

      {report && (
        <section className="loaded-report">
          <div className="loaded-report-heading">
            <div>
              <span className={`report-verdict verdict-${report.verdict}`}>
                {report.verdict.toUpperCase()}
              </span>
              <h3>导入的审片结果</h3>
              <p>{report.summary}</p>
            </div>
            <span>{new Date(report.reviewedAt).toLocaleString()}</span>
          </div>
          <div className="loaded-findings">
            {report.findings.map((finding) => (
              <article
                className={`finding finding-${finding.severity}`}
                key={finding.id}
              >
                <div>
                  <span>
                    {finding.severity.toUpperCase()} /{" "}
                    {finding.category.toUpperCase()}
                  </span>
                  <button
                    className="icon-text-button"
                    disabled={!filmUrl}
                    onClick={() => {
                      const v = video.current;
                      if (v) {
                        v.pause();
                        v.currentTime = finding.frame / project.format.fps;
                        v.scrollIntoView({ block: "center" });
                      }
                    }}
                  >
                    {finding.timecode} · 帧 {finding.frame}　定位
                  </button>
                </div>
                <p>{finding.observation}</p>
                <small>建议 · {finding.recommendation}</small>
              </article>
            ))}
          </div>
          <div className="loaded-checks">
            {report.checks.map((check) => (
              <span
                key={check.id}
                title={check.evidence}
                className={`loaded-check check-${check.status}`}
              >
                {check.status === "pass" ? (
                  <Check size={12} />
                ) : (
                  <CircleHelp size={12} />
                )}
                {check.label}
              </span>
            ))}
          </div>
        </section>
      )}

      <div className="review-note">
        <ShieldAlert size={14} />
        <span>
          AI
          审查只提供修改建议。对品牌、事实、素材授权和敏感数据，仍需要人工确认。
        </span>
        <span>HUMAN FINAL PASS</span>
      </div>
    </div>
  );
}
