import React, { useEffect } from 'react';
import { CloudRain, Music, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { MOOD_LABELS, type MusicMood } from '../engine/sound';
import type { AudioPrefs } from '../engine/storage';

export interface AudioMixerPopoverProps {
  prefs: AudioPrefs;
  mood: MusicMood;
  onChange: (next: AudioPrefs) => void;
  onTestChime: () => void;
  onClose: () => void;
}

export const AudioMixerPopover: React.FC<AudioMixerPopoverProps> = ({
  prefs,
  mood,
  onChange,
  onTestChime,
  onClose,
}) => {
  const moodInfo = MOOD_LABELS[mood];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-sheet"
        style={{ width: 'min(440px, 100%)', padding: '22px 24px' }}
        role="dialog"
        aria-modal="true"
        aria-label="声景与背景音乐调音台"
      >
        <div className="modal-header" style={{ marginBottom: 14, paddingBottom: 12 }}>
          <div>
            <div className="pill pill-amber" style={{ marginBottom: 6 }}>
              <Music size={12} /> 实时生成声景 · GENERATIVE AUDIO
            </div>
            <h3 className="serif" style={{ margin: 0, fontSize: '1.15rem' }}>
              长明七号 · 氛围音台
            </h3>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="关闭声景音台"
          >
            <X size={16} />
          </button>
        </div>

        {/* Now Playing Mood Card */}
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 'var(--radius-sm)',
            background: 'var(--bg-surface-soft)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            marginBottom: 16,
          }}
        >
          <div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              当前随剧情切换曲目
            </div>
            <div className="serif" style={{ fontSize: '0.96rem', fontWeight: 700 }}>
              {moodInfo.title}
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
              {moodInfo.subtitle}
            </div>
          </div>
          <button
            type="button"
            className={`btn btn-sm ${prefs.enabled ? 'btn-primary' : ''}`}
            onClick={() => onChange({ ...prefs, enabled: !prefs.enabled })}
          >
            {prefs.enabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span>{prefs.enabled ? '声景已开启' : '已静音'}</span>
          </button>
        </div>

        {/* 3 Independent Sliders */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.84rem',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Music size={14} color="var(--accent-amber)" /> 背景音乐（暖电钢 / 氛围和弦）
              </span>
              <span className="mono" style={{ color: 'var(--accent-amber)' }}>
                {Math.round(prefs.bgmVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              disabled={!prefs.enabled}
              value={prefs.bgmVolume}
              onChange={(e) =>
                onChange({ ...prefs, bgmVolume: Number(e.target.value) })
              }
              className="editorial-range"
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.84rem',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CloudRain size={14} color="var(--accent-slate)" /> 窗外秋雨环境白噪
              </span>
              <span className="mono" style={{ color: 'var(--accent-slate)' }}>
                {Math.round(prefs.rainVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              disabled={!prefs.enabled}
              value={prefs.rainVolume}
              onChange={(e) =>
                onChange({ ...prefs, rainVolume: Number(e.target.value) })
              }
              className="editorial-range"
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.84rem',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} color="var(--accent-sage)" /> 纸感交互与打字音效
              </span>
              <span className="mono" style={{ color: 'var(--accent-sage)' }}>
                {Math.round(prefs.sfxVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              disabled={!prefs.enabled}
              value={prefs.sfxVolume}
              onChange={(e) =>
                onChange({ ...prefs, sfxVolume: Number(e.target.value) })
              }
              className="editorial-range"
            />
          </label>
        </div>

        <div
          style={{
            marginTop: 18,
            paddingTop: 12,
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <button
            type="button"
            className="btn btn-sm"
            disabled={!prefs.enabled}
            onClick={onTestChime}
          >
            试听解锁和弦
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            完成
          </button>
        </div>
      </div>
    </div>
  );
};
