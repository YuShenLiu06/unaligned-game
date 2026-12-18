import React, { useEffect } from 'react';
import { History, RotateCcw, X } from 'lucide-react';
import type { CheckpointSnapshot } from '../engine/types';

export interface CheckpointModalProps {
  checkpoints: CheckpointSnapshot[];
  onRestore: (checkpointId: string) => void;
  onClose: () => void;
}

export const CheckpointModal: React.FC<CheckpointModalProps> = ({
  checkpoints,
  onRestore,
  onClose,
}) => {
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
        style={{ width: 'min(480px, 100%)', padding: 24 }}
        role="dialog"
        aria-modal="true"
        aria-label="夜色存档点回溯"
      >
        <div className="modal-header" style={{ marginBottom: 14, paddingBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <History size={16} color="var(--text-secondary)" />
            <h3 className="serif" style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>
              回溯节点
            </h3>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="关闭"
          >
            <X size={16} />
          </button>
        </div>

        <p style={{ margin: '0 0 14px', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
          每夜开场会自动记录一次快照。你可以随时回到任意一晚的门前，改写分叉或避开陷阱。
        </p>

        {checkpoints.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            暂无可回溯的夜色节点。
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[...checkpoints].reverse().map((cp) => (
              <div
                key={cp.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface-soft)',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.86rem', fontWeight: 500, color: 'var(--text-primary)' }}>
                    {cp.label}
                  </div>
                  <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    CYCLE {cp.cycle}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onRestore(cp.id)}
                >
                  <RotateCcw size={13} />
                  <span>回到此处</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
