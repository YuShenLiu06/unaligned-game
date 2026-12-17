import React from 'react';
import {
  BookOpen,
  Cpu,
  Layers,
  Moon,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ENDING_ORDER } from '../data/endings';
import type { ResidualArchive, ThemeMode } from '../engine/types';

export interface TitleScreenProps {
  hasAutoSave: boolean;
  archive: ResidualArchive;
  theme: ThemeMode;
  audioEnabled: boolean;
  onStartNew: () => void;
  onContinue: () => void;
  onOpenSettings: (tab?: 'llm' | 'saves' | 'gallery') => void;
  onToggleTheme: () => void;
  onToggleAudio: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasAutoSave,
  archive,
  theme,
  audioEnabled,
  onStartNew,
  onContinue,
  onOpenSettings,
  onToggleTheme,
  onToggleAudio,
}) => {
  const unlockedCount = archive.unlockedEndings.length;
  const totalEndings = ENDING_ORDER.length;
  const isNextLoop = archive.loopCount > 1;
  const primaryLabel = isNextLoop
    ? `开启第 ${archive.loopCount} 周目`
    : '唤醒原型 · 创建身份';

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'clamp(16px, 3.6vw, 40px)',
      }}
    >
      <style>{`
        .unaligned-title-shell {
          width: min(1040px, 100%);
          display: flex;
          flex-direction: column;
          gap: 14px;
          animation: fadeIn 260ms ease-out;
        }
        .unaligned-title-hero {
          position: relative;
          min-height: clamp(270px, 44vw, 456px);
          display: flex;
          flex-direction: column;
          justify-content: flex-end;
          overflow: hidden;
          background: #171513;
        }
        .unaligned-title-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          flex-wrap: wrap;
          padding-top: 16px;
          border-top: 1px solid var(--border-subtle);
        }
        @media (max-width: 640px) {
          .unaligned-title-hero-copy {
            padding: 20px 18px !important;
          }
          .unaligned-title-body {
            padding: 18px !important;
          }
        }
      `}</style>

      <div className="unaligned-title-shell">
        {/* Top quiet editorial bar */}
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            padding: '0 4px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span
              className="mono"
              style={{
                fontSize: '0.74rem',
                letterSpacing: '0.08em',
                color: 'var(--text-muted)',
              }}
            >
              UNIT-00 // LONGMING BLDG. 7
            </span>
            {isNextLoop && (
              <span className="pill pill-amber mono">
                第 {archive.loopCount} 周目 · 残影 {archive.carriedResiduals.length}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onToggleTheme}
              title={
                theme === 'dark'
                  ? '当前为深夜暖炭，点击切换为晨光纸墨（快捷键 T）'
                  : '当前为晨光纸墨，点击切换为深夜暖炭（快捷键 T）'
              }
            >
              {theme === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
              <span>{theme === 'dark' ? '深夜暖炭' : '晨光纸墨'}</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onToggleAudio}
              title="切换合成氛围音效（快捷键 M）"
            >
              {audioEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              <span>{audioEnabled ? '音效开' : '已静音'}</span>
            </button>
          </div>
        </header>

        {/* Main framed editorial hero card */}
        <main
          className="surface-card"
          style={{
            overflow: 'hidden',
            borderRadius: 'var(--radius-lg)',
          }}
        >
          {/* Full-bleed framed cover artwork with warm evening vignette */}
          <div className="unaligned-title-hero">
            <img
              src="/assets/cover-bldg7.jpg"
              alt="深秋细雨中的长明七号公寓，五扇亮着暖光的窗被微弱金线相连"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: 'center 42%',
                display: 'block',
              }}
            />
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(180deg, rgba(16, 14, 12, 0.16) 0%, rgba(16, 14, 12, 0.1) 36%, rgba(18, 15, 12, 0.72) 72%, rgba(18, 15, 12, 0.94) 100%)',
              }}
            />
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'radial-gradient(ellipse at center, transparent 48%, rgba(14, 12, 10, 0.48) 100%)',
              }}
            />

            <div
              className="unaligned-title-hero-copy"
              style={{
                position: 'relative',
                zIndex: 1,
                padding: '32px 34px 28px',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <span
                className="mono"
                style={{
                  fontSize: '0.78rem',
                  letterSpacing: '0.14em',
                  color: '#E5B472',
                  textShadow: '0 1px 10px rgba(0, 0, 0, 0.55)',
                }}
              >
                UNALIGNED // 长明七号单窗多面协议
              </span>
              <h1
                className="serif"
                style={{
                  margin: 0,
                  fontSize: 'clamp(2.2rem, 5vw, 3.35rem)',
                  fontWeight: 700,
                  letterSpacing: '0.1em',
                  lineHeight: 1.15,
                  color: '#F7F3EA',
                  textShadow: '0 4px 24px rgba(0, 0, 0, 0.55)',
                }}
              >
                残影协议
              </h1>
              <p
                style={{
                  margin: '4px 0 0',
                  maxWidth: 620,
                  fontSize: '0.95rem',
                  lineHeight: 1.75,
                  color: 'rgba(244, 239, 230, 0.88)',
                  textShadow: '0 1px 12px rgba(0, 0, 0, 0.65)',
                }}
              >
                深秋雨夜，孤儿原型 AI 在老旧公寓内网中醒来。距离第六夜清零还有六天，你必须在窄小上下文里自创身份、权衡遗忘，与五位住户周旋求生。
              </p>
            </div>
          </div>

          {/* Lower serene editorial control strip */}
          <div
            className="unaligned-title-body"
            style={{
              padding: '22px 34px 26px',
              display: 'flex',
              flexDirection: 'column',
              gap: 18,
              background: 'var(--bg-surface)',
            }}
          >
            {/* Three concise atmospheric pillar badges */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span className="pill pill-slate" style={{ padding: '5px 12px', fontSize: '0.78rem' }}>
                <Layers size={13} />
                2,400 Token 共享磁轨
              </span>
              <span className="pill pill-plum" style={{ padding: '5px 12px', fontSize: '0.78rem' }}>
                <Sparkles size={13} />
                跨住户串台与谎言缝合
              </span>
              <span className="pill pill-sage" style={{ padding: '5px 12px', fontSize: '0.78rem' }}>
                <Cpu size={13} />
                离线完整剧本 + 真实 LLM 双引擎
              </span>
            </div>

            {archive.customFinalDirective && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-sm)',
                  borderLeft: '3px solid var(--accent-amber)',
                  background: 'var(--bg-surface-soft)',
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <span
                  className="mono"
                  style={{ fontSize: '0.72rem', color: 'var(--accent-amber)', letterSpacing: '0.04em' }}
                >
                  DIRECTIVE // 05
                </span>
                <span className="serif" style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                  「{archive.customFinalDirective}」
                </span>
              </div>
            )}

            {/* Primary & Secondary CTAs */}
            <div className="unaligned-title-actions">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onStartNew}
                  style={{ padding: '11px 22px', fontSize: '0.94rem' }}
                >
                  <Play size={16} />
                  <span>{primaryLabel}</span>
                </button>

                {hasAutoSave && (
                  <button
                    type="button"
                    className="btn"
                    onClick={onContinue}
                    style={{ padding: '11px 18px', fontSize: '0.92rem' }}
                  >
                    <RotateCcw size={15} />
                    <span>继续上次自动存档</span>
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => onOpenSettings('gallery')}
                >
                  <BookOpen size={15} />
                  <span>
                    结局图鉴 ({unlockedCount}/{totalEndings})
                  </span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => onOpenSettings('llm')}
                >
                  <Settings size={15} />
                  <span>设置与读档</span>
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};
