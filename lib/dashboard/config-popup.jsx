/**
 * [Claude-authored file]
 * Created: 2026-02-22 | Model: claude-opus-4-6
 * Task: Reusable settings popup with Submit/Cancel actions
 * Prompt summary: "popup component for widget configuration with onSubmit, onCancel, and content props"
 */
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import "styles/config-popup.scss"

// [Claude] Task: render a modal popup overlay with settings content and Submit/Cancel buttons
// Prompt: "popup component that pops up setting options upon clicking Configure"
// Date: 2026-02-22 | Model: claude-opus-4-6
// [Composer] Task: click-outside-to-close for document-anchored (scrollTop) mode via document mousedown listener
// Prompt: "clicking outside dashboard-settings-popup should close it; check parent chain to avoid false closes"
// Date: 2026-04-09
// [Claude claude-4.7-opus] Task: migrate ConfigPopup from createElement to JSX
// Prompt: "translate this project to render components with JSX instead"
// [Claude Opus 5 (1M context)] Task: optional footerLeft slot so a caller can put status text opposite the buttons
// Prompt: "stick it on the left side of the button row with align-items: center"
// ------------------------------------------------------------------------------------------
// @desc Render a widget settings popup. The centered modal mode is portaled to document.body because a dashboard
//   grid cell carries `transform` and `filter`, which make it the containing block for a `position: fixed`
//   descendant: rendered in place, the overlay would be laid out against the cell instead of the viewport, so a
//   widget in the right column centered its popup half off the right edge. The scrollTop mode is anchored to the
//   document by absolute positioning and renders in place.
// @param {Object} props
//   - {string} [title] - Heading shown above the body
//   - {Function} onSubmit - Called when the submit button is clicked
//   - {Function} onCancel - Called on Cancel, a backdrop click, or (scrollTop mode) a mousedown outside the popup
//   - {string} [submitLabel] - Submit button text
//   - {ReactNode} children - Popup body
//   - {ReactNode} [footerLeft] - Content placed at the left of the button row
//   - {number} [scrollTop] - When given, anchor the popup at this document offset instead of centering a modal
// @returns {ReactElement} The popup, portaled to document.body in modal mode
export default function ConfigPopup({ title, onSubmit, onCancel, submitLabel = 'Submit', children, footerLeft, scrollTop }) {
  const containerRef = useRef(null);

  useEffect(() => {
    if (scrollTop === undefined) return;
    const handleMouseDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) onCancel();
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [scrollTop, onCancel]);

  const overlayStyle = scrollTop !== undefined
    ? { position: 'absolute', top: scrollTop, left: 0, right: 0, minHeight: '100vh', pointerEvents: 'none',
        alignItems: 'flex-start', padding: '16px' }
    : undefined;

  const popup = (
    <div
      className="config-popup-overlay"
      style={overlayStyle}
      onClick={scrollTop === undefined ? (e) => { if (e.target === e.currentTarget) onCancel(); } : undefined}
    >
      <div
        className="config-popup-container"
        ref={containerRef}
        style={scrollTop !== undefined ? { pointerEvents: 'auto' } : undefined}
      >
        {title ? (
          <div className="config-popup-header">
            <h3 className="config-popup-title">{title}</h3>
          </div>
        ) : null}
        <div className="config-popup-body">{children}</div>
        <div className="config-popup-actions">
          {footerLeft ? <div className="config-popup-footer-left">{footerLeft}</div> : null}
          <button className="config-popup-btn config-popup-btn--cancel" onClick={onCancel}>Cancel</button>
          <button className="config-popup-btn config-popup-btn--submit" onClick={onSubmit}>{submitLabel}</button>
        </div>
      </div>
    </div>
  );
  const canPortal = scrollTop === undefined && typeof document !== "undefined" && document.body;
  return canPortal ? createPortal(popup, document.body) : popup;
}
