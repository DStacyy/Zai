import React from "react";
import {
  BookOpen,
  Code2,
  Globe,
  Layers,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import { ZaiLogo } from "../components/common/ZaiLogo";
import { useApp } from "../context/AppContext";

export const AboutPage: React.FC = () => {
  const { settings, setActivePage, pushToast } = useApp();
  const links = settings.advanced.aboutLinks;

  const handleLinkClick = (label: string, url: string) => {
    if (!url.trim()) {
      pushToast(
        "info",
        `${label} Not Configured Yet`,
        "Configure your official URL in Settings → Advanced whenever ready."
      );
      return;
    }
    navigator.clipboard?.writeText(url.trim()).catch(() => {});
    pushToast("info", `${label} Copied to Clipboard`, url.trim());
  };

  return (
    <div
      className="page-view"
      style={{
        alignItems: "center",
        justifyContent: "center",
        overflowY: "auto",
        padding: 28,
      }}
    >
      <div
        className="surface-card"
        style={{
          width: "100%",
          maxWidth: 560,
          padding: "34px 32px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          gap: 16,
        }}
      >
        <ZaiLogo size={74} title="Zai" />

        <div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 750, letterSpacing: "-0.02em" }}>
            Zai
          </h1>
          <div
            className="pill"
            style={{ marginTop: 8, fontFamily: "var(--font-mono)", fontSize: 12 }}
          >
            Version 1.0.0 • Tauri 2 Desktop
          </div>
        </div>

        <p
          style={{
            margin: 0,
            fontSize: 14,
            lineHeight: 1.6,
            color: "var(--text-secondary)",
            maxWidth: 440,
          }}
        >
          Zai is a modern, minimalist, local-first desktop MP4 video player with adaptive
          glass/solid design tokens, integrated Gamer Toolkit, and a 100% database-less JSON
          architecture.
        </p>

        {/* Highlights Grid */}
        <div
          style={{
            width: "100%",
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 10,
            textAlign: "left",
            marginTop: 4,
          }}
        >
          <div
            style={{
              padding: 12,
              borderRadius: "var(--radius-sm)",
              background: "var(--input-bg)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 7, fontWeight: 600, fontSize: 12.5 }}>
              <ShieldCheck size={15} color="#10b981" />
              <span>100% Local & Private</span>
            </div>
            <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 4 }}>
              Zero accounts, zero telemetry, zero external servers or cloud dependencies.
            </div>
          </div>

          <div
            style={{
              padding: 12,
              borderRadius: "var(--radius-sm)",
              background: "var(--input-bg)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 7, fontWeight: 600, fontSize: 12.5 }}>
              <Layers size={15} color="var(--accent)" />
              <span>Database-less JSON</span>
            </div>
            <div style={{ fontSize: 11.5, color: "var(--text-secondary)", marginTop: 4 }}>
              Atomic JSON files with automatic backup recovery — no SQLite or background indexing.
            </div>
          </div>
        </div>

        {/* Configurable Credits & License */}
        <div
          style={{
            width: "100%",
            padding: "12px 16px",
            borderRadius: "var(--radius-sm)",
            background: "var(--input-bg)",
            border: "1px solid var(--border-subtle)",
            fontSize: 12.5,
            display: "flex",
            flexDirection: "column",
            gap: 6,
            textAlign: "left",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span style={{ color: "var(--text-muted)" }}>Developer / Credits</span>
            <span style={{ fontWeight: 500 }}>{links.developerName}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span style={{ color: "var(--text-muted)" }}>License</span>
            <span style={{ fontWeight: 500 }}>{links.licenseLabel}</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
          <button
            type="button"
            className="btn"
            onClick={() => handleLinkClick("GitHub URL", links.githubUrl)}
          >
            <Code2 size={15} />
            <span>{links.githubUrl ? "GitHub" : "GitHub (Placeholder)"}</span>
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => handleLinkClick("Website URL", links.websiteUrl)}
          >
            <Globe size={15} />
            <span>{links.websiteUrl ? "Website" : "Website (Placeholder)"}</span>
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => handleLinkClick("Documentation URL", links.docsUrl)}
          >
            <BookOpen size={15} />
            <span>Documentation (Local /docs)</span>
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setActivePage("settings")}
            title="Configure credits, URLs, and license in Settings → Advanced"
          >
            <Sliders size={15} />
            <span>Configure Metadata</span>
          </button>
        </div>
      </div>
    </div>
  );
};
