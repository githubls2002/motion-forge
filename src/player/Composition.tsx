import { AbsoluteFill, Audio, staticFile, useCurrentFrame } from "remotion";
import type { StudioProject, StudioShot } from "../schema/project";
import type { CSSProperties } from "react";
import "./film.css";

type Props = { project: StudioProject; shot: StudioShot; frame: number };
const ramp = (x: number) => Math.max(0, Math.min(x, 1));
const ease = (x: number) => 1 - Math.pow(1 - ramp(x), 4);
const glide = (x: number) => (1 - Math.cos(Math.PI * ramp(x))) / 2;
const up = (t: number, y = 40) => ({
  opacity: ease(t),
  transform: `translateY(${(1 - ease(t)) * y}px)`,
});
const size = (text: string, width: number, max: number) =>
  Math.min(
    max,
    width /
      Math.max(
        ...text
          .split("\n")
          .map((line) =>
            [...line].reduce(
              (n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.59),
              0,
            ),
          ),
        1,
      ),
  );

function Product({ shot, project, frame }: Props) {
  const s = shot.screen!;
  const { fps } = project.format;
  const p = frame / shot.range.duration;
  const at = frame / fps;
  const rise = ease(at / 0.83);
  const z = glide((p - 0.1) / 0.82);
  const mix = glide((p - 0.39) / 0.12);
  const side = s.layout === "side";
  const right = !!s.reverse;
  const brand = s.layout === "brand";
  const full = s.layout === "full";
  const stage: CSSProperties = full
    ? { left: 104, top: 101, width: 1712, height: 836 }
    : side
      ? { left: right ? -130 : 708, top: 146, width: 1342, height: 791 }
      : { left: 100, top: 224, width: 1720, height: 704 };
  const zoom =
    1 + (s.zoom - 1) * (side ? 0.35 + 0.65 * z : full ? z : 0.8 + 0.2 * z);
  const posX = Math.min(
    0,
    Math.max((1 - zoom) * 100, 50 - 100 * s.focusX * zoom),
  );
  const posY = Math.min(
    0,
    Math.max((1 - zoom) * 100, 50 - 100 * s.focusY * zoom),
  );
  const inShot = shot.range.start === 0;
  return (
    <>
      {brand && (
        <div className={"mf-brand " + (inShot ? "intro" : "outro")}>
          <svg
            width="1920"
            height="1080"
            viewBox="0 0 1920 1080"
            style={{ position: "absolute", inset: 0 }}
          >
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <path
                key={i}
                d="M-80 760 C220 760 248 640 375 650 S550 948 846 746 S1120 510 1280 580 S1510 730 1660 510 S1860 300 2060 300"
                fill="none"
                stroke="var(--accent)"
                opacity={
                  (i === 0 ? 0.85 : 0.24 - i * 0.028) * (inShot ? 1 : 0.46)
                }
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - glide(at / 1.55 - i * 0.035)}
                strokeWidth={i === 0 ? 5 : 2}
                transform={`translate(0 ${i * 19 + (inShot ? 0 : 130)})`}
              />
            ))}
          </svg>
          <div
            className="mf-brand-core"
            style={{
              ...up(at / 0.75),
              ...(inShot ? { left: 152, top: 214 } : {}),
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 29 }}>
              <img
                src={staticFile(s.image)}
                style={{ width: inShot ? 70 : 122, height: inShot ? 70 : 122 }}
              />
              <span style={{ fontSize: inShot ? 36 : 98, fontWeight: 700 }}>
                {project.overlay?.brand ?? project.title}
              </span>
            </div>
            <div
              style={{
                ...up((at - 0.22) / 0.7),
                fontSize: inShot ? 103 : 56,
                fontWeight: inShot ? 700 : 500,
                letterSpacing: 2,
                marginTop: 32,
                whiteSpace: "pre-line",
              }}
            >
              {shot.title}
            </div>
            <div
              style={{
                ...up((at - 0.48) / 0.65),
                color: "var(--accent)",
                letterSpacing: 5,
                fontSize: 27,
                marginTop: 26,
              }}
            >
              {s.label}
            </div>
          </div>
        </div>
      )}
      {!brand && (
        <>
          {!full && (
            <div
              className="mf-head"
              style={{
                left: side && right ? 1320 : 118,
                top: side ? 305 : 105,
                ...up(at / 0.62),
              }}
            >
              <div
                style={{
                  color: "var(--accent)",
                  fontSize: 25,
                  letterSpacing: 3,
                  fontWeight: 600,
                }}
              >
                {s.label}
              </div>
              <div
                style={{
                  ...up((at - 0.09) / 0.68),
                  fontSize: side ? size(shot.title, 530, 87) : 58,
                  whiteSpace: "pre-line",
                  lineHeight: 1.32,
                  fontWeight: 700,
                  marginTop: side ? 26 : 7,
                }}
              >
                {shot.title}
              </div>
              {side && (
                <>
                  <div
                    style={{
                      width: 92 * ease((at - 0.3) / 0.66),
                      height: 5,
                      margin: "36px 0 32px",
                      background: "var(--accent)",
                    }}
                  />
                  <div
                    style={{
                      ...up((at - 0.43) / 0.6),
                      fontSize: 34,
                      opacity: 0.77 * ease((at - 0.43) / 0.6),
                      lineHeight: 1.65,
                      whiteSpace: "pre-line",
                    }}
                  >
                    {shot.visual}
                  </div>
                </>
              )}
            </div>
          )}
          <div
            className="mf-window"
            style={{
              ...stage,
              opacity: rise,
              transform: `perspective(3000px) translate(${(1 - rise) * (side ? (right ? -130 : 130) : 0)}px,${(1 - rise) * 72}px) rotateY(${side ? (right ? 6 : -6) * (1 - z) : 0}deg) scale(${0.95 + rise * 0.05})`,
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: 0,
                transformOrigin: "0 0",
                transform: `translate(${posX}%,${posY}%) scale(${zoom})`,
              }}
            >
              {[s.image, s.next].map((src, i) =>
                src ? (
                  <img
                    key={src + i}
                    src={staticFile(src)}
                    style={{
                      position: "absolute",
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      objectPosition: `${s.focusX * 100}% ${s.focusY * 100}%`,
                      opacity: i ? mix : 1,
                    }}
                  />
                ) : null,
              )}
            </div>
          </div>
          {full && (
            <div
              className="mf-tag"
              style={{ ...up((at - 0.38) / 0.65), right: 118, bottom: 162 }}
            >
              {shot.title}
            </div>
          )}
        </>
      )}
      {!brand && (
        <div className="mf-meta" style={{ left: 110 }}>
          {project.overlay?.brand}　/　
          {String(project.shots.indexOf(shot) + 1).padStart(2, "0")}
        </div>
      )}
      <div className="mf-meta" style={{ right: 104, opacity: 0.78 }}>
        {project.overlay?.note}
      </div>
      <div
        className="mf-wipe"
        style={{
          transform: `scaleX(${glide((p - 0.917) / 0.083)})`,
          display: project.shots.at(-1) === shot ? "none" : undefined,
        }}
      />
      {!inShot && (
        <div
          className="mf-wipe"
          style={{
            transform: `scaleX(${1 - glide(at / 0.26)})`,
            transformOrigin: "right",
          }}
        />
      )}
    </>
  );
}

const queue = ["1048", "1047", "1046", "1045", "1044", "1043"];
function Demo({ shot, frame }: Props) {
  const p = frame / Math.max(1, shot.range.duration - 1);
  const { recipe: r } = shot;
  const t = ease(p * 2.7);
  const reveal = glide((p - 0.28) * 3);
  const sweep = r === "cursor-filter-sweep";
  const number = Number(shot.caption.match(/\d{1,6}/)?.[0] ?? 5);
  const count = Math.round(number * ease(p * 2.5));
  const progress = ease(p * 3.4);
  const rows = r === "row-cascade";
  return (
    <>
      <div className="mf-meta" style={{ left: 135 }}>
        MOTION　/　{r.toUpperCase().replaceAll("-", " ")}
      </div>
      {r === "message-arrives" ? (
        <div
          className="mf-card mf-message"
          style={{ ...up(p * 3.8 + 0.08, 120) }}
        >
          <span className="mf-message-icon">↗</span>
          <div>
            <span>店铺消息　·　刚刚</span>
            <h1 style={{ fontSize: size(shot.caption, 994, 68) }}>
              {shot.caption || shot.title}
            </h1>
          </div>
        </div>
      ) : r === "shared-panel-expand" || sweep || rows ? (
        <div
          className="mf-card mf-table"
          style={{
            height: sweep ? 729 : 213 + 516 * t,
            width: sweep ? 1392 : 1200 + 192 * t,
          }}
        >
          <div className="mf-toolbar">
            <strong>订单列表</strong>
            <b
              style={{
                background: sweep && p > 0.28 ? "var(--accent)" : "#ffffff13",
                color: sweep && p > 0.28 ? "var(--bg)" : "inherit",
              }}
            >
              待发货
            </b>
          </div>
          {queue.map((id, i) => {
            const a = sweep ? 1 : ease((p - i * 0.047 - 0.08) * 4.2);
            const hidden = sweep && i === 2 ? 1 - reveal : 1;
            return (
              <div
                className="mf-row"
                key={id}
                style={{ ...up(a), height: hidden * 85, opacity: a * hidden }}
              >
                <span>#{id}</span>
                <span>订单 {String(i + 1).padStart(2, "0")}</span>
                <b style={{ color: i === 2 ? "#a4aca5" : "var(--accent)" }}>
                  {i === 2 ? "已发货" : "待发货"}
                </b>
              </div>
            );
          })}
          {sweep && (
            <svg
              width="58"
              height="58"
              style={{
                position: "absolute",
                top: 320 - 235 * progress,
                left: 960 + 289 * progress,
                opacity: 1 - glide((p - 0.58) * 4),
              }}
              viewBox="0 0 40 40"
            >
              <path
                fill="#fff"
                stroke="#152019"
                strokeWidth="2"
                d="M2 2 L33 17 L19 20 L15 36 Z"
              />
            </svg>
          )}
        </div>
      ) : r === "count-and-hold" ? (
        <div style={{ ...up(p * 3), textAlign: "center" }}>
          <div
            style={{
              fontSize: 300,
              fontWeight: 650,
              lineHeight: 1,
              color: "var(--accent)",
            }}
          >
            {count}
          </div>
          <div style={{ fontSize: 62, marginTop: 20 }}>
            {shot.caption.replace(/^\d+\s*/, "") || shot.title}
          </div>
          <div
            className="mf-line"
            style={{ transform: `scaleX(${glide(p * 2.2)})` }}
          />
        </div>
      ) : (
        <div
          style={{
            transform: `scale(${r === "slow-push" ? 0.88 + 0.18 * glide(p) : 1})`,
            textAlign: "center",
            maxWidth: 1480,
          }}
        >
          {r === "quiet-impact" && (
            <div
              className="mf-pulse"
              style={{ transform: `scale(${0.2 + 3 * t})`, opacity: 1 - t }}
            />
          )}
          {r === "line-trace" && (
            <div className="mf-line" style={{ transform: `scaleX(${t})` }} />
          )}
          <div
            style={{
              ...up(p * 3 - (r === "line-trace" ? 0.55 : 0)),
              fontSize: size(shot.title, 1400, 108),
              fontWeight: 700,
              whiteSpace: "pre-line",
            }}
          >
            {shot.title}
          </div>
          <div
            style={{
              ...up((p - 0.16) * 3.5),
              fontSize: 44,
              marginTop: 38,
              color: "var(--accent)",
            }}
          >
            {shot.visual}
          </div>
        </div>
      )}
    </>
  );
}
function Frame(props: Props) {
  const { shot, frame } = props;

  const len = shot.range.duration;
  const captionAlpha = ramp(
    Math.min(frame + 1, len - frame) / Math.min(6, len / 2),
  );
  const showCaption =
    shot.screen || !["message-arrives", "count-and-hold"].includes(shot.recipe);
  return (
    <AbsoluteFill className="mf-frame">
      {shot.screen ? <Product {...props} /> : <Demo {...props} />}
      {showCaption && shot.caption && (
        <div
          className="mf-caption"
          style={{
            opacity: captionAlpha,
            fontSize: size(shot.caption, 1580, 40),
          }}
        >
          {shot.caption}
        </div>
      )}
    </AbsoluteFill>
  );
}
export function FilmFrame({
  project,
  frame,
}: {
  project: StudioProject;
  frame: number;
}) {
  const { width, height } = project.format;
  const shot = project.shots.find(
    (s) => s.range.start <= frame && s.range.start + s.range.duration > frame,
  );
  const scale = Math.min(width / 1920, height / 1080);
  const { look } = project;
  return (
    <AbsoluteFill style={{ background: look.background, overflow: "hidden" }}>
      <div
        className="mf-film"
        style={
          {
            left: (width - 1920 * scale) / 2,
            top: (height - 1080 * scale) / 2,
            transform: `scale(${scale})`,
            color: look.foreground,
            fontFamily: look.typeface,
            "--accent": look.accent,
            "--surface": look.surface,
            "--bg": look.background,
          } as CSSProperties
        }
      >
        {shot && (
          <Frame
            shot={shot}
            project={project}
            frame={frame - shot.range.start}
          />
        )}
      </div>
    </AbsoluteFill>
  );
}
export function ForgeComposition({ project }: { project: StudioProject }) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill>
      <FilmFrame project={project} frame={frame} />
      {Object.entries(project.audio ?? {}).map(
        ([key, audio]) =>
          audio && (
            <Audio key={key} src={staticFile(audio.path)} volume={audio.gain} />
          ),
      )}
    </AbsoluteFill>
  );
}
