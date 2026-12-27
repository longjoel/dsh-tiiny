window.__ModuleLoader__.load({ id: 'dsh-tiiny', factory: (require) => {
  var module = { exports: {} }
  var exports = module.exports
  Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

  var React = require('react')
  var h = React.createElement
  var useState = React.useState
  var useEffect = React.useEffect
  var useCallback = React.useCallback
  var useMemo = React.useMemo

  var API = '/tiiny/api'

  var css = [
    '.tiiny-page{display:flex;flex-direction:column;gap:18px;padding:2px 2px 36px;color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5}',
    '.tiiny-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}',
    '.tiiny-title{margin:0;font-size:20px;line-height:28px;font-weight:600;letter-spacing:-.01em}',
    '.tiiny-sub{margin:3px 0 0;color:var(--dsw-alias-label-tertiary);font-size:12px;word-break:break-all}',
    '.tiiny-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
    '.tiiny-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:14px;padding:16px}',
    '.tiiny-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px;flex-wrap:wrap}',
    '.tiiny-card-title{margin:0;font-size:14px;font-weight:600}',
    '.tiiny-card-note{color:var(--dsw-alias-label-tertiary);font-size:12px}',
    '.tiiny-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}',
    '.tiiny-metric{background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);border-radius:11px;padding:12px;min-width:0}',
    '.tiiny-metric-label{color:var(--dsw-alias-label-tertiary);font-size:11px;text-transform:uppercase;letter-spacing:.065em;font-weight:600}',
    '.tiiny-metric-value{margin-top:5px;font-size:21px;line-height:26px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.tiiny-metric-sub{margin-top:2px;color:var(--dsw-alias-label-tertiary);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.tiiny-bar{height:5px;border-radius:999px;background:var(--dsw-alias-border-l2);overflow:hidden;margin-top:9px}',
    '.tiiny-bar>span{display:block;height:100%;border-radius:inherit;background:var(--dsw-alias-state-business-primary);transition:width .35s ease}',
    '.tiiny-bar.warn>span{background:var(--dsw-alias-state-warn-primary)}',
    '.tiiny-bar.danger>span{background:var(--dsw-alias-state-error-primary)}',
    '.tiiny-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid var(--dsw-alias-border-l2);min-width:0}',
    '.tiiny-row:first-child{border-top:none}',
    '.tiiny-row-main{min-width:0;flex:1}',
    '.tiiny-row-title{font-size:13px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.tiiny-row-sub{color:var(--dsw-alias-label-tertiary);font-size:11px;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.tiiny-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}',
    '.tiiny-pill{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:3px 9px;font-size:11px;font-weight:600;line-height:17px;white-space:nowrap;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary)}',
    '.tiiny-dot{width:6px;height:6px;border-radius:999px;background:var(--dsw-alias-label-tertiary);flex:none}',
    '.tiiny-pill.ok{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 35%,transparent)}',
    '.tiiny-pill.ok .tiiny-dot{background:var(--dsw-alias-state-success-primary)}',
    '.tiiny-pill.warn{color:var(--dsw-alias-state-warn-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 35%,transparent)}',
    '.tiiny-pill.warn .tiiny-dot{background:var(--dsw-alias-state-warn-primary)}',
    '.tiiny-pill.err{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,transparent)}',
    '.tiiny-pill.err .tiiny-dot{background:var(--dsw-alias-state-error-primary)}',
    '.tiiny-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background .12s ease,border-color .12s ease,opacity .12s ease}',
    '.tiiny-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}',
    '.tiiny-btn:disabled{opacity:.45;cursor:default}',
    '.tiiny-btn.primary{background:var(--dsw-alias-button-primary-fill);border-color:transparent;color:var(--dsw-alias-label-primary-foreground)}',
    '.tiiny-btn.primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}',
    '.tiiny-btn.danger{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 32%,var(--dsw-alias-border-l2))}',
    '.tiiny-btn.small{height:26px;padding:0 9px;font-size:11px}',
    '.tiiny-input{height:34px;width:100%;box-sizing:border-box;border-radius:8px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:0 10px;font:inherit;font-size:13px;outline:none}',
    '.tiiny-input:focus{border-color:var(--dsw-alias-border-selected)}',
    '.tiiny-form{display:grid;gap:9px;max-width:430px;margin-top:12px}',
    '.tiiny-form-row{display:grid;gap:5px}',
    '.tiiny-form label{font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
    '.tiiny-note{color:var(--dsw-alias-label-tertiary);font-size:12px;margin:0}',
    '.tiiny-error{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 9%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 24%,transparent);border-radius:8px;padding:8px 10px;font-size:12px;word-break:break-word}',
    '.tiiny-ok{color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 9%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-state-success-primary) 24%,transparent);border-radius:8px;padding:8px 10px;font-size:12px}',
    '.tiiny-kv{display:grid;grid-template-columns:minmax(92px,150px) minmax(0,1fr);gap:6px 14px;font-size:12px}',
    '.tiiny-kv dt{color:var(--dsw-alias-label-tertiary)}',
    '.tiiny-kv dd{margin:0;min-width:0;word-break:break-word}',
    '.tiiny-code{display:flex;align-items:center;gap:8px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:7px 9px;min-width:0}',
    '.tiiny-code>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.tiiny-table{width:100%;border-collapse:collapse;font-size:12px}',
    '.tiiny-table th{text-align:left;color:var(--dsw-alias-label-tertiary);font-size:10px;text-transform:uppercase;letter-spacing:.06em;font-weight:600;padding:0 8px 6px 0;border-bottom:1px solid var(--dsw-alias-border-l2)}',
    '.tiiny-table td{padding:8px 8px 8px 0;border-bottom:1px solid var(--dsw-alias-border-l2);vertical-align:top;word-break:break-word}',
    '.tiiny-table tr:last-child td{border-bottom:none}',
    '.tiiny-empty{padding:18px;text-align:center;color:var(--dsw-alias-label-tertiary);font-size:12px}',
    '.tiiny-split{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:18px}',
    '.tiiny-section-label{font-size:11px;font-weight:600;color:var(--dsw-alias-label-tertiary);text-transform:uppercase;letter-spacing:.06em;margin:16px 0 8px}',
    '.tiiny-model-group{margin-top:16px}',
    '.tiiny-model-group .tiiny-section-label{display:flex;align-items:baseline;gap:8px;margin:0 0 2px}',
    '.tiiny-model-count{display:inline-flex;min-width:18px;justify-content:center;padding:0 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);font-size:10.5px;line-height:16px;font-variant-numeric:tabular-nums;letter-spacing:0;text-transform:none;color:var(--dsw-alias-label-secondary)}',
    '.tiiny-model-hint{font-size:11px;font-weight:400;text-transform:none;letter-spacing:0;color:var(--dsw-alias-label-tertiary)}',
    '.tiiny-model-empty{color:var(--dsw-alias-label-tertiary);font-size:12px;padding:6px 0 2px}',
    '.tiiny-table-wrap{overflow-x:auto;margin-top:12px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px}',
    '.tiiny-table{width:100%;border-collapse:collapse;font-size:12.5px;min-width:640px}',
    '.tiiny-table th{position:sticky;top:0;text-align:left;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary);background:var(--dsw-alias-bg-layer-2);padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l2);white-space:nowrap}',
    '.tiiny-table th[data-sort]{cursor:pointer;user-select:none}',
    '.tiiny-table th[data-sort]:hover{color:var(--dsw-alias-label-primary)}',
    '.tiiny-table th .tiiny-sort{opacity:.45;margin-left:4px;font-size:9px}',
    '.tiiny-table td{padding:8px 10px;border-top:1px solid var(--dsw-alias-border-l2);vertical-align:middle;color:var(--dsw-alias-label-primary)}',
    '.tiiny-table tbody tr:hover td{background:var(--dsw-alias-bg-layer-1)}',
    '.tiiny-table .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.tiiny-table .name{font-weight:500;max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.tiiny-table .sub{color:var(--dsw-alias-label-tertiary);font-size:11px}',
    '.tiiny-table .actions{text-align:right;white-space:nowrap}',
    '.tiiny-table .actions .tiiny-btn{margin-left:6px}',
    '.tiiny-table tr[data-flagged] td:first-child{box-shadow:inset 2px 0 0 var(--dsw-alias-state-warn-primary)}',
    '.tiiny-table-empty{padding:18px;text-align:center;color:var(--dsw-alias-label-tertiary);font-size:12px}',
    '.tiiny-flag{color:var(--dsw-alias-state-warn-primary)}',
    '.tiiny-model-live{display:inline-block;width:6px;height:6px;margin-left:7px;border-radius:999px;background:var(--dsw-alias-state-success-primary);vertical-align:middle}',
    '.tiiny-secret{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
    '.tiiny-secret .tiiny-code{flex:1;min-width:200px}',
    '.tiiny-spin{width:13px;height:13px;border:2px solid color-mix(in srgb,currentColor 30%,transparent);border-top-color:currentColor;border-radius:999px;animation:tiiny-spin .7s linear infinite}',
    '@keyframes tiiny-spin{to{transform:rotate(360deg)}}',
    '.tiiny-provider{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:10px 12px;background:var(--dsw-alias-bg-layer-2);display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}',
    '.tiiny-provider-main{min-width:0;flex:1}',
    '.tiiny-provider-title{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;flex-wrap:wrap}',
    '.tiiny-provider-sub{color:var(--dsw-alias-label-tertiary);font-size:11px;margin-top:2px;word-break:break-word}',
    '.tiiny-models-extra{margin-top:12px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-2);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
    '.tiiny-models-extra-main{min-width:0;flex:1}',
    '.tiiny-models-extra-title{font-size:12px;font-weight:600}',
    '.tiiny-models-extra-sub{font-size:11px;color:var(--dsw-alias-label-tertiary);margin-top:2px;word-break:break-word}',
    '.tiiny-notice{position:fixed;right:18px;bottom:18px;z-index:1200;width:min(430px,calc(100vw - 36px));box-sizing:border-box;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:14px;padding:14px 16px;box-shadow:0 12px 32px rgba(0,0,0,.22);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5}',
    '.tiiny-notice-head{display:flex;align-items:center;gap:8px;font-weight:600;font-size:13px}',
    '.tiiny-notice-head .tiiny-spin{flex:none}',
    '.tiiny-notice-sub{color:var(--dsw-alias-label-tertiary);font-size:12px;margin-top:3px;word-break:break-word}',
    '.tiiny-notice-list{margin-top:10px;max-height:260px;overflow:auto}',
    '.tiiny-notice-row{display:flex;align-items:center;gap:9px;padding:7px 0;border-top:1px solid var(--dsw-alias-border-l2);cursor:pointer}',
    '.tiiny-notice-row:first-child{border-top:none}',
    '.tiiny-notice-row input{accent-color:var(--dsw-alias-state-business-primary);width:15px;height:15px;flex:none;margin:0}',
    '.tiiny-notice-row-main{flex:1;min-width:0}',
    '.tiiny-notice-row-title{font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.tiiny-notice-row-sub{font-size:11px;color:var(--dsw-alias-label-tertiary)}',
    '.tiiny-notice-npu{font-size:11px;font-weight:600;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
    '.tiiny-notice-actions{display:flex;gap:8px;margin-top:12px;align-items:center;flex-wrap:wrap}',
    '.tiiny-toolrow{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:12px 14px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;min-width:0}',
    '.tiiny-toolrow-head{display:flex;align-items:center;gap:8px;font-weight:600;flex-wrap:wrap}',
    '.tiiny-toolrow-path{color:var(--dsw-alias-label-tertiary);font-size:11px;margin-top:3px;word-break:break-all;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}',
    '.tiiny-toolrow-note{color:var(--dsw-alias-label-tertiary);font-size:11px;margin-top:6px;word-break:break-word}',
    '.tiiny-toolrow-extra{margin-top:8px;white-space:pre-wrap;word-break:break-word;font-size:12px;color:var(--dsw-alias-label-secondary)}',
    '.tiiny-toolimg{display:block;max-width:100%;max-height:420px;width:auto;height:auto;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);margin-top:10px;cursor:zoom-in;background:var(--dsw-alias-bg-layer-2)}',
    // In a turn the image is evidence, not the subject: keep the conversation readable.
    '.tiiny-toolimg.thumb{max-width:200px;max-height:140px;object-fit:contain;margin-top:0;border-radius:8px}',
    '.tiiny-toolimg.thumb.full{max-width:100%;max-height:none}',
    '.tiiny-tail-images{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}',
    '.tiiny-toolimg.full{max-height:none;cursor:zoom-out}',
    '.tiiny-toolimg-loading{display:flex;align-items:center;gap:8px;margin-top:10px;color:var(--dsw-alias-label-tertiary);font-size:12px}',
    '.tiiny-tail{display:flex;flex-direction:column;gap:10px;margin-top:10px;min-width:0}',
    '.tiiny-live{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);border-radius:11px;padding:8px 11px;margin:0 auto 8px;max-width:var(--dsh-content-width,760px);font-size:12px;color:var(--dsw-alias-label-primary)}',
    '.tiiny-live-head{display:flex;align-items:center;gap:8px;min-width:0}',
    '.tiiny-live-title{font-weight:600;white-space:nowrap}',
    '.tiiny-live-progress{color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0}',
    '.tiiny-live-toggle{background:none;border:none;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:11px;cursor:pointer;padding:2px 4px}',
    '.tiiny-live-toggle:hover{color:var(--dsw-alias-label-primary)}',
    '.tiiny-live-list{display:flex;flex-direction:column;gap:6px;margin-top:8px;border-top:1px solid var(--dsw-alias-border-l2);padding-top:8px}',
    '.tiiny-live-row{display:flex;align-items:center;gap:9px;min-width:0}',
    '.tiiny-live-row-main{flex:1;min-width:0}',
    '.tiiny-live-row-title{font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.tiiny-live-row-sub{font-size:11px;color:var(--dsw-alias-label-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.tiiny-live-bar{height:3px;border-radius:999px;background:var(--dsw-alias-border-l2);overflow:hidden;margin-top:4px}',
    '.tiiny-live-bar>span{display:block;height:100%;background:var(--dsw-alias-state-business-primary);transition:width .5s ease}',
    '.tiiny-live-ok{color:var(--dsw-alias-state-success-primary)}',
    '.tiiny-glb{display:flex;flex-direction:column;gap:6px}',
    '.tiiny-glb-canvas{display:block;width:100%;height:340px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:radial-gradient(circle at 50% 35%, color-mix(in srgb,var(--dsw-alias-bg-layer-2) 92%,white 8%), var(--dsw-alias-bg-layer-1));touch-action:none;cursor:grab}',
    '.tiiny-glb-canvas:active{cursor:grabbing}',
    '.tiiny-glb-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none}',
    '.tiiny-glb-loading,.tiiny-glb-error{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--dsw-alias-label-tertiary);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 88%,transparent);padding:8px 12px;border-radius:9px}',
    '.tiiny-glb-error{color:var(--dsw-alias-state-error-primary);max-width:80%;text-align:center}',
    '.tiiny-glb-frame{position:relative}',
    '.tiiny-glb-hint{font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}',
    '.tiiny-glb-path{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10.5px;color:var(--dsw-alias-label-tertiary);word-break:break-all}',
    '.tiiny-glb-pane{height:100%;justify-content:flex-start;padding:10px;box-sizing:border-box}',
    '.tiiny-glb-canvas-pane{flex:1;height:auto;min-height:200px}',
    '.tiiny-video{display:flex;flex-direction:column;gap:8px;padding:10px;box-sizing:border-box}',
    '.tiiny-video-player{display:block;width:100%;height:auto;max-height:calc(100vh - 260px);background:#000;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);object-fit:contain;outline:none}',
    '.tiiny-video-empty{display:flex;align-items:center;justify-content:center;min-height:160px}',
    '.tiiny-audio{display:flex;flex-direction:column;gap:9px;margin-top:10px}',
    '.tiiny-audio-pane{margin-top:0;padding:14px;box-sizing:border-box}',
    '.tiiny-svg-pane{display:flex;flex-direction:column;gap:8px;align-items:center;padding:14px;box-sizing:border-box;height:100%;overflow:auto}',
    '.tiiny-svg-image{max-width:100%;max-height:calc(100vh - 260px);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:10px}',
    '.tiiny-text-pane{display:flex;flex-direction:column;gap:8px;padding:12px;box-sizing:border-box;height:100%}',
    '.tiiny-text-body{flex:1;margin:0;overflow:auto;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l2);border-radius:9px;padding:10px}',
    '.tiiny-share{display:flex;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap;border:1px dashed var(--dsw-alias-state-warn-primary);border-radius:10px;padding:8px 10px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
    '.tiiny-audio-row{display:flex;align-items:center;gap:8px}',
    '.tiiny-audio-player{flex:1;min-width:0;height:38px;outline:none}',
    '.tiiny-audio-btn{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);cursor:pointer;font-size:15px;padding:0}',
    '.tiiny-audio-btn:hover{background:var(--dsw-alias-bg-layer-3,var(--dsw-alias-bg-layer-2))}',
    '.tiiny-audio-btn[aria-pressed="true"]{border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary)}',
    '.tiiny-audio-meta{display:flex;align-items:center;gap:10px;flex-wrap:wrap;color:var(--dsw-alias-label-tertiary);font-size:11px}',
    '.tiiny-audio-meta input[type="range"]{width:108px;accent-color:var(--dsw-alias-state-business-primary)}',
    '.tiiny-audio-loading{display:flex;align-items:center;gap:8px;margin-top:10px;color:var(--dsw-alias-label-tertiary);font-size:12px}',
    '.tiiny-audio-missing{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px;color:var(--dsw-alias-label-tertiary);font-size:12px}',
    '.tiiny-voice{display:flex;flex-direction:column;gap:10px}',
    '.tiiny-voice-form{display:flex;flex-direction:column;gap:8px}',
    '.tiiny-voice-input,.tiiny-voice-textarea{width:100%;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;padding:8px 10px;outline:none}',
    '.tiiny-voice-textarea{min-height:64px;resize:vertical}',
    '.tiiny-voice-input:focus,.tiiny-voice-textarea:focus{border-color:var(--dsw-alias-state-business-primary)}',
    '.tiiny-voice-chip{display:inline-flex;align-items:center;gap:6px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);padding:3px 10px;font-size:11px;color:var(--dsw-alias-label-secondary);cursor:pointer;margin:0 6px 6px 0}',
    '.tiiny-voice-chip[aria-pressed="true"]{border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-state-business-primary)}',
    '@media (max-width:640px){.tiiny-page{gap:14px}.tiiny-card{padding:13px}.tiiny-kv{grid-template-columns:1fr}.tiiny-kv dd{margin-bottom:4px}}'
  ].join('')

  function clsx() {
    var out = ''
    for (var i = 0; i < arguments.length; i++) {
      var value = arguments[i]
      if (!value) continue
      out = out ? out + ' ' + value : String(value)
    }
    return out
  }

  async function request(path, options) {
    var response
    try {
      response = await fetch(API + path, {
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        ...(options || {})
      })
    } catch (error) {
      throw new Error('Cannot reach the Tiiny backend: ' + (error && error.message ? error.message : String(error)))
    }
    var text = await response.text()
    var data
    try { data = text ? JSON.parse(text) : {} } catch (_) { data = { error: text } }
    if (!response.ok) {
      throw new Error((data && data.error) || ('Request failed (' + response.status + ')'))
    }
    return data
  }

  function pct(value) {
    var number = Number(value)
    return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 0
  }

  function formatPercent(value) {
    var number = Number(value)
    return Number.isFinite(number) ? number.toFixed(1).replace('.0', '') + '%' : '—'
  }

  function formatBytes(bytes) {
    var number = Number(bytes)
    if (!Number.isFinite(number) || number <= 0) return '—'
    var units = ['B', 'KiB', 'MiB', 'GiB', 'TiB']
    var i = 0
    while (number >= 1024 && i < units.length - 1) { number /= 1024; i++ }
    return number.toFixed(number >= 10 || i === 0 ? 1 : 2) + ' ' + units[i]
  }

  function mask(value) {
    if (!value) return 'not configured'
    if (value.length <= 10) return value.slice(0, 2) + '…' + value.slice(-2)
    return value.slice(0, 8) + '…' + value.slice(-4)
  }

  function copyText(value) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(value)
    return new Promise(function (resolve, reject) {
      var area = document.createElement('textarea')
      area.value = value
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      try {
        document.execCommand('copy')
        resolve()
      } catch (error) {
        reject(error)
      } finally {
        document.body.removeChild(area)
      }
    })
  }

  function Pill(props) {
    var state = props.state || 'idle'
    var className = state === 'unlocked' ? 'ok' : state === 'locked' || state === 'unreachable' ? 'err' : state === 'missing' ? 'warn' : ''
    return h('span', { className: clsx('tiiny-pill', className) }, h('span', { className: 'tiiny-dot' }), props.children)
  }

  function Metric(props) {
    var value = pct(props.value)
    var barClass = value >= 90 ? 'danger' : value >= 70 ? 'warn' : ''
    return h('div', { className: 'tiiny-metric' },
      h('div', { className: 'tiiny-metric-label' }, props.label),
      h('div', { className: 'tiiny-metric-value' }, props.display != null ? props.display : formatPercent(props.value)),
      props.sub ? h('div', { className: 'tiiny-metric-sub', title: props.sub }, props.sub) : null,
      props.bar === false ? null : h('div', { className: clsx('tiiny-bar', barClass) }, h('span', { style: { width: value + '%' } }))
    )
  }

  function CodeLine(props) {
    return h('div', { className: 'tiiny-code' },
      h('span', { className: 'tiiny-mono', title: props.value }, props.children != null ? props.children : props.value),
      props.onCopy ? h('button', {
        type: 'button',
        className: 'tiiny-btn small',
        onClick: props.onCopy
      }, props.copied ? 'Copied' : 'Copy') : null
    )
  }

  function SecretRow(props) {
    var revealed = props.revealed
    var value = props.value || ''
    return h('div', { className: 'tiiny-secret' },
      h(CodeLine, { value: value, onCopy: value ? props.onCopy : null, copied: props.copied },
        h('span', { className: 'tiiny-mono' }, revealed ? value : mask(value))),
      value ? h('button', {
        type: 'button',
        className: 'tiiny-btn small',
        onClick: props.onToggle
      }, revealed ? 'Hide' : 'Reveal') : null
    )
  }

  function useSummary() {
    var _data = useState(null), data = _data[0], setData = _data[1]
    var _error = useState(null), error = _error[0], setError = _error[1]
    var _loading = useState(true), loading = _loading[0], setLoading = _loading[1]
    var _updated = useState(null), updated = _updated[0], setUpdated = _updated[1]

    var load = useCallback(async function (quiet) {
      if (!quiet) setLoading(true)
      try {
        var next = await request('/summary')
        setData(next)
        setError(null)
        setUpdated(Date.now())
      } catch (reason) {
        setError(reason && reason.message ? reason.message : String(reason))
      } finally {
        setLoading(false)
      }
    }, [])

    useEffect(function () {
      load(false)
      var timer = setInterval(function () { load(true) }, 5000)
      return function () { clearInterval(timer) }
    }, [load])

    return { data: data, error: error, loading: loading, updated: updated, reload: load, setData: setData }
  }

  function LoginForm(props) {
    var _username = useState(''), username = _username[0], setUsername = _username[1]
    var _password = useState(''), password = _password[0], setPassword = _password[1]
    var _main = useState(''), mainPassword = _main[0], setMainPassword = _main[1]
    var _needMain = useState(false), needMain = _needMain[0], setNeedMain = _needMain[1]
    var _busy = useState(false), busy = _busy[0], setBusy = _busy[1]
    var _error = useState(null), error = _error[0], setError = _error[1]
    var _notice = useState(null), notice = _notice[0], setNotice = _notice[1]

    async function submit(event) {
      event.preventDefault()
      setBusy(true)
      setError(null)
      setNotice(null)
      try {
        var result = await request('/login', {
          method: 'POST',
          body: JSON.stringify({ username: username, password: password, mainPassword: mainPassword || undefined })
        })
        if (result.needPassword && !result.ok) {
          setNeedMain(true)
          setNotice('Your Tiiny account uses a main password. Enter it to finish unlocking.')
        } else {
          setNotice('Signed in. Device unlocked.')
          setMainPassword('')
          if (props.onDone) props.onDone()
        }
      } catch (reason) {
        setError(reason && reason.message ? reason.message : String(reason))
      } finally {
        setBusy(false)
      }
    }

    return h('form', { className: 'tiiny-form', onSubmit: submit },
      h('div', { className: 'tiiny-form-row' },
        h('label', { htmlFor: 'tiiny-username' }, 'Tiiny username'),
        h('input', { id: 'tiiny-username', className: 'tiiny-input', value: username, autoComplete: 'username', onChange: function (e) { setUsername(e.target.value) } })
      ),
      h('div', { className: 'tiiny-form-row' },
        h('label', { htmlFor: 'tiiny-password' }, 'Account password'),
        h('input', { id: 'tiiny-password', className: 'tiiny-input', type: 'password', value: password, autoComplete: 'current-password', onChange: function (e) { setPassword(e.target.value) } })
      ),
      needMain ? h('div', { className: 'tiiny-form-row' },
        h('label', { htmlFor: 'tiiny-main-password' }, 'Main password'),
        h('input', { id: 'tiiny-main-password', className: 'tiiny-input', type: 'password', value: mainPassword, autoComplete: 'current-password', onChange: function (e) { setMainPassword(e.target.value) } })
      ) : null,
      error ? h('div', { className: 'tiiny-error' }, error) : null,
      notice ? h('div', { className: 'tiiny-ok' }, notice) : null,
      h('div', { className: 'tiiny-actions' },
        h('button', { type: 'submit', className: 'tiiny-btn primary', disabled: busy || !username || !password },
          busy ? h('span', { className: 'tiiny-spin' }) : null,
          busy ? 'Signing in…' : 'Sign in')
      )
    )
  }

  function AuthCard(props) {
    var data = props.data
    var auth = data.auth || {}
    var state = auth.state || 'missing'
    var _revealDevice = useState(false), revealDevice = _revealDevice[0], setRevealDevice = _revealDevice[1]
    var _revealProvider = useState(false), revealProvider = _revealProvider[0], setRevealProvider = _revealProvider[1]
    var _copied = useState(null), copied = _copied[0], setCopied = _copied[1]
    var _unlockOpen = useState(false), unlockOpen = _unlockOpen[0], setUnlockOpen = _unlockOpen[1]
    var _main = useState(''), mainPassword = _main[0], setMainPassword = _main[1]
    var _busy = useState(false), busy = _busy[0], setBusy = _busy[1]
    var _error = useState(null), error = _error[0], setError = _error[1]
    var _notice = useState(null), notice = _notice[0], setNotice = _notice[1]

    function markCopied(kind, value) {
      copyText(value).then(function () {
        setCopied(kind)
        setTimeout(function () { setCopied(null) }, 1600)
      }).catch(function () {})
    }

    async function submitUnlock(event) {
      event.preventDefault()
      setBusy(true)
      setError(null)
      setNotice(null)
      try {
        await request('/unlock', {
          method: 'POST',
          body: JSON.stringify({ mainPassword: mainPassword })
        })
        setNotice('Device unlocked.')
        setMainPassword('')
        setUnlockOpen(false)
        if (props.onRefresh) props.onRefresh()
      } catch (reason) {
        setError(reason && reason.message ? reason.message : String(reason))
      } finally {
        setBusy(false)
      }
    }

    var stateLabel = state === 'unlocked' ? 'Unlocked' : state === 'locked' ? 'Locked' : state === 'missing' ? 'No credential' : state === 'unreachable' ? 'Unreachable' : state

    return h('section', { className: 'tiiny-card' },
      h('div', { className: 'tiiny-card-head' },
        h('div', null,
          h('h3', { className: 'tiiny-card-title' }, 'Access and keys'),
          h('div', { className: 'tiiny-card-note' }, 'Device lock state, account, and API credentials.')
        ),
        h(Pill, { state: state }, stateLabel)
      ),
      h('p', { className: 'tiiny-note' }, auth.message || ''),
      auth.account ? h('dl', { className: 'tiiny-kv', style: { marginTop: '10px' } },
        h('dt', null, 'Account'),
        h('dd', null, auth.account.username || '—'),
        h('dt', null, 'Email'),
        h('dd', null, auth.account.email || '—')
      ) : null,

      state === 'locked' || state === 'missing' ? h('div', { style: { marginTop: '10px' } },
        h('div', { className: 'tiiny-section-label' }, state === 'locked' ? 'Unlock this device' : 'Sign in to this device'),
        state === 'locked' ? h('div', null,
          !unlockOpen ? h('div', { className: 'tiiny-actions' },
            h('button', { type: 'button', className: 'tiiny-btn primary', onClick: function () { setUnlockOpen(true) } }, 'Unlock with main password'),
            h('button', { type: 'button', className: 'tiiny-btn', onClick: function () { props.onToggleLogin() } }, 'Use Tiiny account')
          ) : h('form', { className: 'tiiny-form', onSubmit: submitUnlock },
            h('div', { className: 'tiiny-form-row' },
              h('label', { htmlFor: 'tiiny-main-unlock' }, 'Main password'),
              h('input', { id: 'tiiny-main-unlock', className: 'tiiny-input', type: 'password', value: mainPassword, autoFocus: true, onChange: function (e) { setMainPassword(e.target.value) } })
            ),
            error ? h('div', { className: 'tiiny-error' }, error) : null,
            notice ? h('div', { className: 'tiiny-ok' }, notice) : null,
            h('div', { className: 'tiiny-actions' },
              h('button', { type: 'submit', className: 'tiiny-btn primary', disabled: busy || !mainPassword }, busy ? 'Unlocking…' : 'Unlock'),
              h('button', { type: 'button', className: 'tiiny-btn', onClick: function () { setUnlockOpen(false); setError(null) } }, 'Cancel')
            )
          )
        ) : null,
        props.showLogin ? h(LoginForm, { onDone: props.onRefresh }) : null
      ) : null,

      h('div', { className: 'tiiny-section-label' }, 'API credentials'),
      h('div', { style: { display: 'grid', gap: '8px' } },
        h('div', null,
          h('div', { className: 'tiiny-row-sub', style: { marginBottom: '4px' } }, 'Device auth key'),
          h(SecretRow, {
            value: auth.deviceKey,
            revealed: revealDevice,
            onToggle: function () { setRevealDevice(!revealDevice) },
            copied: copied === 'device',
            onCopy: function () { markCopied('device', auth.deviceKey) }
          })
        ),
        h('div', null,
          h('div', { className: 'tiiny-row-sub', style: { marginBottom: '4px' } }, 'Harness provider key (TIINY_API_KEY)'),
          h(SecretRow, {
            value: auth.providerKey,
            revealed: revealProvider,
            onToggle: function () { setRevealProvider(!revealProvider) },
            copied: copied === 'provider',
            onCopy: function () { markCopied('provider', auth.providerKey) }
          })
        )
      ),
      state === 'unlocked' ? h('div', { style: { marginTop: '12px' } },
        h('button', {
          type: 'button',
          className: 'tiiny-btn small',
          onClick: function () { setUnlockOpen(!unlockOpen) }
        }, unlockOpen ? 'Hide main-password unlock' : 'Unlock with main password'),
        unlockOpen ? h('form', { className: 'tiiny-form', onSubmit: submitUnlock },
          h('div', { className: 'tiiny-form-row' },
            h('label', { htmlFor: 'tiiny-main-unlock-2' }, 'Main password'),
            h('input', { id: 'tiiny-main-unlock-2', className: 'tiiny-input', type: 'password', value: mainPassword, onChange: function (e) { setMainPassword(e.target.value) } })
          ),
          error ? h('div', { className: 'tiiny-error' }, error) : null,
          notice ? h('div', { className: 'tiiny-ok' }, notice) : null,
          h('div', { className: 'tiiny-actions' },
            h('button', { type: 'submit', className: 'tiiny-btn', disabled: busy || !mainPassword }, busy ? 'Unlocking…' : 'Unlock')
          )
        ) : null
      ) : null
    )
  }

  function StatusCard(props) {
    var data = props.data
    var npu = (data.status && data.status.npu) || {}
    var hardware = (data.status && data.status.hardware) || {}
    var device = (hardware.devices && hardware.devices[0]) || {}
    var memory = hardware.memory || {}
    var cpu = hardware.cpu || {}
    var npuPercent = Number(npu.npu_total) ? (Number(npu.npu_used) / Number(npu.npu_total)) * 100 : 0
    var npuRamPercent = Number(device.mem_total_mb) ? (Number(device.mem_used_mb) / Number(device.mem_total_mb)) * 100 : 0
    var running = (data.status && data.status.running) || {}
    var instances = (running.instances && running.instances.running) || []
    var loaded = npu.models || []
    var loadedIds = instances.map(function (instance) { return instance.model_id })

    return h('section', { className: 'tiiny-card' },
      h('div', { className: 'tiiny-card-head' },
        h('div', null,
          h('h3', { className: 'tiiny-card-title' }, 'Live status'),
          h('div', { className: 'tiiny-card-note' }, data.device && data.device.name ? data.device.name + ' · ' + (data.device.version ? 'firmware ' + data.device.version : 'firmware unknown') : 'Tiiny Pocket')
        ),
        data.device && data.device.connection ? h(Pill, null, data.device.connection) : null
      ),
      h('div', { className: 'tiiny-grid' },
        h(Metric, { label: 'NPU allocation', value: npuPercent, display: Number.isFinite(Number(npu.npu_used)) ? npu.npu_used + '%' : '—', sub: (npu.npu_available != null ? npu.npu_used + ' of ' + npu.npu_total + ' used · ' + npu.npu_available + '% free' : 'NPU memory') }),
        h(Metric, { label: 'NPU compute', value: device.util_percent, display: formatPercent(device.util_percent), sub: device.model || 'LQ50 NPU' }),
        h(Metric, { label: 'NPU RAM', value: npuRamPercent, display: formatPercent(npuRamPercent), sub: formatBytes(Number(device.mem_used_mb) * 1024 * 1024) + ' / ' + formatBytes(Number(device.mem_total_mb) * 1024 * 1024) }),
        h(Metric, { label: 'SOC', value: cpu.total_percent, display: formatPercent(cpu.total_percent), sub: 'System CPU' }),
        h(Metric, { label: 'RAM', value: memory.usage_percent, display: formatPercent(memory.usage_percent), sub: 'Device memory' })
      ),
      h('div', { className: 'tiiny-section-label' }, 'Loaded models'),
      loaded.length === 0 ? h('div', { className: 'tiiny-empty' }, 'Nothing loaded. Load a model below to start the NPU.') :
        loaded.map(function (model) {
          var instance = instances.find(function (item) { return item.model_id === model.model_id })
          return h('div', { className: 'tiiny-row', key: model.model_id },
            h('div', { className: 'tiiny-row-main' },
              h('div', { className: 'tiiny-row-title', title: model.model_id }, model.model_id),
              h('div', { className: 'tiiny-row-sub' }, model.status + ' · ' + model.npu_usage + '% NPU' + (instance && instance.port ? ' · port ' + instance.port : ''))
            ),
            h('button', {
              type: 'button',
              className: 'tiiny-btn small danger',
              disabled: props.busy === model.model_id,
              onClick: function () { props.onUnload(model.model_id) }
            }, props.busy === model.model_id ? h('span', { className: 'tiiny-spin' }) : null, props.busy === model.model_id ? 'Unloading…' : 'Unload')
          )
        }),
      running.pending && running.pending.length ? h('div', { className: 'tiiny-note', style: { marginTop: '8px' } }, 'Pending: ' + running.pending.join(', ')) : null
    )
  }

  /** Most recently used first; never-used models fall back to their download time. */
  function modelRecency(model, instance) {
    if (instance && instance.last_inference_time) return instance.last_inference_time
    if (instance && instance.use_time) return instance.use_time
    if (model && model.downloaded_time) return model.downloaded_time
    if (model && model.udpate_time) return model.udpate_time
    return 0
  }

  function timeAgo(seconds) {
    if (!seconds) return 'never used'
    var delta = Math.max(0, Math.floor(Date.now() / 1000) - seconds)
    if (delta < 60) return 'just now'
    if (delta < 3600) return Math.floor(delta / 60) + 'm ago'
    if (delta < 86400) return Math.floor(delta / 3600) + 'h ago'
    return Math.floor(delta / 86400) + 'd ago'
  }

  /**
   * Merged model + storage grid. One row per installed model with its state
   * (running / loaded in memory / installed), size, NPU share and last use.
   * Columns sort on click; device-wide controls sit above the table.
   */
  /** A row is flagged only when it carries a non-empty reason. */
  function isFlagged(model) {
    return typeof model.reason === 'string' && model.reason.trim().length > 0
  }

  function ModelGrid(props) {
    var auditState = useState(null), audit = auditState[0], setAudit = auditState[1]
    var loadState = useState(null), loading = loadState[0], setLoading = loadState[1]
    var errState = useState(null), error = errState[0], setError = errState[1]
    var sortState = useState({ key: 'state', dir: 1 }), sort = sortState[0], setSort = sortState[1]
    var armedState = useState(null), armed = armedState[0], setArmed = armedState[1]
    var noticeState = useState(null), notice = noticeState[0], setNotice = noticeState[1]
    var actionState = useState(null), actionBusy = actionState[0], setActionBusy = actionState[1]
    var filterState = useState('all'), filter = filterState[0], setFilter = filterState[1]
    var importState = useState(''), importUrl = importState[0], setImportUrl = importState[1]

    // A caller may supply already-loaded data (render harness, tests); the live
    // page leaves it undefined and fetches on mount.
    var preset = props.data || null
    function load() {
      Promise.all([request('/cleanup'), request('/downloads')]).then(function (results) {
        setAudit({ models: results[0].models || [], disk: results[0].disk, suggestedIds: results[0].suggestedIds || [], prunableBytes: results[0].prunableBytes || 0 })
        setLoading(results[1])
        setError(null)
      }).catch(function (cause) { setError(cause && cause.message ? cause.message : String(cause)) })
    }
    useEffect(function () {
      load()
      var timer = setInterval(load, 5000)
      return function () { clearInterval(timer) }
    }, [])

    function run(path, body, label) {
      setActionBusy(label); setNotice(null)
      request(path, { method: 'POST', body: JSON.stringify(body) }).then(function (result) {
        setNotice(label + (result && result.jobId ? ' started — progress is in the Waiting on Tiiny card.' : ' done.'))
        setArmed(null)
        setTimeout(load, 900)
      }).catch(function (cause) { setError(cause && cause.message ? cause.message : String(cause)) })
        .then(function () { setActionBusy(null) })
    }

    var rows = (audit && audit.models) || (preset && preset.audit && preset.audit.models) || []
    var flagged = rows.filter(isFlagged)
    var effective = loading || (preset && preset.downloads) || null
    var tasks = (effective && effective.tasks) || []
    var firmware = effective && effective.firmware
    var auditView = audit || (preset && preset.audit) || null

    var STATE_RANK = { running: 0, loaded: 1, installed: 2 }
    var shown = rows.filter(function (r) {
      if (filter === 'in-use') return r.inUse
      if (filter === 'flagged') return isFlagged(r)
      if (filter === 'installed') return r.servingState === 'installed'
      return true
    })
    function cmp(a, b) {
      var k = sort.key, d = sort.dir
      var va, vb
      if (k === 'state') { va = STATE_RANK[a.servingState]; vb = STATE_RANK[b.servingState] }
      else if (k === 'name') { va = String(a.name).toLowerCase(); vb = String(b.name).toLowerCase() }
      else if (k === 'type') { va = String(a.type); vb = String(b.type) }
      else if (k === 'size') { va = a.sizeBytes; vb = b.sizeBytes }
      else if (k === 'npu') { va = a.npuPercent || 0; vb = b.npuPercent || 0 }
      else { va = a.lastUsed || 0; vb = b.lastUsed || 0 }
      if (va < vb) return -1 * d
      if (va > vb) return 1 * d
      return 0
    }
    var ordered = shown.slice().sort(cmp)

    function head(key, label, numeric) {
      var active = sort.key === key
      return h('th', {
        key: key,
        className: numeric ? 'num' : null,
        'data-sort': active ? (sort.dir > 0 ? 'asc' : 'desc') : 'none',
        'aria-sort': active ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none',
        onClick: function () { setSort({ key: key, dir: active ? -sort.dir : (numeric ? -1 : 1) }) },
      }, label, h('span', { className: 'tiiny-sort' }, active ? (sort.dir > 0 ? '▲' : '▼') : '↕'))
    }

    function stateCell(model) {
      var label = model.servingState === 'running' ? 'Running' : model.servingState === 'loaded' ? 'In memory' : 'Installed'
      var cls = model.servingState === 'running' ? 'ok' : model.servingState === 'loaded' ? 'warn' : ''
      return h('span', { className: 'tiiny-pill ' + cls }, h('span', { className: 'tiiny-dot' }), label)
    }

    function actions(model) {
      var key = 'Delete ' + model.model.split('/').pop()
      var deleting = actionBusy === key
      var buttons = []
      if (model.inUse) {
        buttons.push(h('button', {
          key: 'toggle', type: 'button', className: 'tiiny-btn small danger',
          disabled: props.busy === model.model || Boolean(actionBusy),
          onClick: function () { props.onUnload(model.model) },
        }, props.busy === model.model ? '…' : 'Unload'))
      } else {
        buttons.push(h('button', {
          key: 'toggle', type: 'button', className: 'tiiny-btn small primary',
          disabled: props.busy === model.model || Boolean(actionBusy),
          onClick: function () { props.onLoad(model.model) },
        }, props.busy === model.model ? '…' : 'Load'))
        buttons.push(h('button', {
          key: 'delete', type: 'button', className: 'tiiny-btn small' + (armed === model.model ? ' danger' : ''),
          disabled: deleting,
          onClick: function () {
            if (armed !== model.model) { setArmed(model.model); return }
            run('/remove', { model: model.model, confirm: model.model }, key)
          },
        }, deleting ? 'Deleting…' : armed === model.model ? 'Confirm' : 'Delete'))
      }
      return h('td', { className: 'actions' }, buttons)
    }

    var children = [
      h('div', { className: 'tiiny-card-head' },
        h('div', null,
          h('h3', { className: 'tiiny-card-title' }, 'Models and storage'),
          h('div', { className: 'tiiny-card-note' },
            rows.length + ' installed · ' + rows.filter(function (r) { return r.servingState === 'running' }).length + ' running' +
            (auditView && auditView.disk ? ' · ' + auditView.disk + ' on disk' : '') +
            (flagged.length ? ' · ' + flagged.length + ' flagged' : ''))),
        h('div', { className: 'tiiny-actions' },
          h('select', {
            className: 'tiiny-voice-input', style: { width: 'auto' }, value: filter,
            onChange: function (event) { setFilter(event.target.value) },
          },
            h('option', { value: 'all' }, 'All'), h('option', { value: 'installed' }, 'On disk only'),
            h('option', { value: 'in-use' }, 'In use'), h('option', { value: 'flagged' }, 'Flagged')),
          flagged.length
            ? h('button', {
              type: 'button', className: 'tiiny-btn small' + (armed === 'prune' ? ' danger' : ''),
              disabled: Boolean(actionBusy),
              onClick: function () {
                if (armed !== 'prune') { setArmed('prune'); return }
                run('/prune', { models: flagged.map(function (r) { return r.model }), confirm: 'prune' }, 'Prune flagged')
              },
            }, armed === 'prune' ? 'Confirm prune' : 'Prune flagged')
            : null,
          h('button', {
            type: 'button', className: 'tiiny-btn small danger',
            disabled: props.busy === 'all' || !rows.some(function (r) { return r.inUse }),
            onClick: props.onUnloadAll,
          }, props.busy === 'all' ? 'Unloading…' : 'Unload all'),
          h('button', { type: 'button', className: 'tiiny-btn small', onClick: load }, 'Refresh'))),
    ]

    if (tasks.length) {
      children.push(h('div', { className: 'tiiny-card-note', style: { marginTop: '6px' } },
        'Transfer: ' + tasks.map(function (t) { return t.name + ' ' + t.percent + '%'; }).join(', ')))
    }
    if (firmware && firmware.device) {
      children.push(h('div', { className: 'tiiny-card-note' },
        'Firmware ' + firmware.device.current +
        (firmware.device.updateAvailable ? ' · update available: ' + firmware.device.available : ' · up to date') +
        (firmware.cli && firmware.cli.installed ? ' · CLI installed' : ' · CLI missing')))
    }

    children.push(h('div', { className: 'tiiny-table-wrap' },
      h('table', { className: 'tiiny-table' },
        h('thead', null, h('tr', null,
          head('name', 'Model', false),
          head('type', 'Type', false),
          head('state', 'State', false),
          head('size', 'Size', true),
          head('npu', 'NPU', true),
          head('lastUsed', 'Last used', false),
          h('th', { className: 'actions', key: 'actions' }, ''))),
        h('tbody', null,
          ordered.length === 0
            ? h('tr', null, h('td', { colSpan: 7 }, h('div', { className: 'tiiny-table-empty' }, rows.length ? 'No model matches this filter.' : 'No models installed.')))
            : ordered.map(function (m) {
              var when = m.lastUsed ? timeAgo(m.lastUsed) : 'never'
              return h('tr', { key: m.model, 'data-flagged': isFlagged(m) ? 'true' : null },
                h('td', { className: 'name', title: m.model }, m.name, h('div', { className: 'sub' }, m.model)),
                h('td', null, m.type || '—', m.input && /audio/i.test(m.input) ? h('div', { className: 'sub' }, 'audio in') : null),
                h('td', null, stateCell(m)),
                h('td', { className: 'num' }, formatBytes(m.sizeBytes)),
                h('td', { className: 'num' }, m.npuPercent != null ? m.npuPercent + '%' : '—'),
                h('td', null, when, m.port ? h('div', { className: 'sub' }, 'port ' + m.port) : null),
                actions(m))
            })))))

    children.push(h('div', { className: 'tiiny-voice-form', style: { marginTop: '14px' } },
      h('div', { className: 'tiiny-section-label' }, 'Import from Hugging Face'),
      h('input', {
        className: 'tiiny-voice-input', placeholder: 'https://huggingface.co/<org>/<model>',
        value: importUrl, onChange: function (event) { setImportUrl(event.target.value) },
      }),
      h('div', { className: 'tiiny-actions' },
        h('button', {
          type: 'button', className: 'tiiny-btn primary',
          disabled: Boolean(actionBusy) || !/^https?:\/\/(www\.)?huggingface\.co\//.test(importUrl),
          onClick: function () {
            if (armed !== importUrl) { setArmed(importUrl); return }
            run('/import', { url: importUrl, confirm: importUrl }, 'Import')
          },
        }, armed === importUrl ? 'Confirm import' : 'Import'))))

    if (notice) children.push(h('div', { className: 'tiiny-ok', style: { marginTop: '10px' } }, notice))
    if (error) children.push(h('div', { className: 'tiiny-error', style: { marginTop: '10px' } }, error))
    return h('section', { className: 'tiiny-card tiiny-storage' }, children)
  }



  function ConnectionCard(props) {
    var data = props.data
    var wifi = data.wifi || {}
    var endpoints = data.endpoints || []
    var services = data.services || []
    var _copied = useState(null), copied = _copied[0], setCopied = _copied[1]

    function markCopied(kind, value) {
      copyText(value).then(function () {
        setCopied(kind)
        setTimeout(function () { setCopied(null) }, 1600)
      }).catch(function () {})
    }

    return h('section', { className: 'tiiny-card' },
      h('div', { className: 'tiiny-card-head' },
        h('div', null,
          h('h3', { className: 'tiiny-card-title' }, 'Connection and endpoints'),
          h('div', { className: 'tiiny-card-note' }, 'Addresses, virtual hostnames, and network state.')
        ),
        wifi.is_connected ? h(Pill, { state: 'unlocked' }, 'Wi-Fi connected') : h(Pill, null, wifi.enabled ? 'Wi-Fi on' : 'Wi-Fi off')
      ),
      h('dl', { className: 'tiiny-kv' },
        h('dt', null, 'Device'),
        h('dd', null, (data.device && data.device.name) || '—'),
        h('dt', null, 'Device ID'),
        h('dd', { className: 'tiiny-mono' }, (data.device && data.device.id) || '—'),
        h('dt', null, 'Connection'),
        h('dd', null, (data.device && data.device.connection) || '—'),
        h('dt', null, 'Status'),
        h('dd', null, (data.device && data.device.status) || '—'),
        h('dt', null, 'Firmware'),
        h('dd', null, (data.device && data.device.version) || '—'),
        h('dt', null, 'Wi-Fi'),
        h('dd', null, wifi.connected_wifi_name ? wifi.connected_wifi_name + (wifi.signal_strength != null ? ' · ' + wifi.signal_strength + '% signal' : '') : (wifi.enabled ? 'on, not connected' : 'off'))
      ),

      h('div', { className: 'tiiny-section-label' }, 'IP addresses'),
      endpoints.length === 0 ? h('div', { className: 'tiiny-empty' }, 'No addresses reported.') :
        h('table', { className: 'tiiny-table' },
          h('thead', null, h('tr', null, h('th', null, 'Endpoint'), h('th', null, 'Address'), h('th', null, ''))),
          h('tbody', null, endpoints.map(function (endpoint, index) {
            var key = 'endpoint-' + index
            return h('tr', { key: key },
              h('td', null, endpoint.label || endpoint.kind || 'Endpoint'),
              h('td', { className: 'tiiny-mono' }, endpoint.address),
              h('td', { style: { whiteSpace: 'nowrap', textAlign: 'right' } },
                h('button', { type: 'button', className: 'tiiny-btn small', onClick: function () { markCopied(key, endpoint.address) } }, copied === key ? 'Copied' : 'Copy')
              )
            )
          }))
        ),

      h('div', { className: 'tiiny-section-label' }, 'Service hostnames'),
      h('p', { className: 'tiiny-note', style: { marginTop: '-2px', marginBottom: '8px' } }, 'The device routes these HTTP Host names to its local services on port 80.'),
      h('table', { className: 'tiiny-table' },
        h('thead', null, h('tr', null, h('th', null, 'Hostname'), h('th', null, 'Service'), h('th', null, ''))),
        h('tbody', null, services.map(function (service, index) {
          var key = 'service-' + index
          return h('tr', { key: key },
            h('td', { className: 'tiiny-mono' }, service.host),
            h('td', null, service.note || '—'),
            h('td', { style: { whiteSpace: 'nowrap', textAlign: 'right' } },
              h('button', { type: 'button', className: 'tiiny-btn small', onClick: function () { markCopied(key, service.host) } }, copied === key ? 'Copied' : 'Copy')
            )
          )
        }))
      ),
      h('p', { className: 'tiiny-note', style: { marginTop: '10px' } }, 'OpenAI-compatible base URL: http://' + ((data.endpoints && data.endpoints[0] && data.endpoints[0].address) || 'device-ip') + '/v1')
    )
  }

  function ProviderCard(props) {
    var provider = (props.data && props.data.provider) || {}
    var credential = provider.credential || {}
    var _busy = useState(false), busy = _busy[0], setBusy = _busy[1]
    var _notice = useState(null), notice = _notice[0], setNotice = _notice[1]
    var _error = useState(null), error = _error[0], setError = _error[1]
    var _copied = useState(false), copied = _copied[0], setCopied = _copied[1]

    async function sync() {
      setBusy(true)
      setError(null)
      setNotice(null)
      try {
        await request('/provider/key', { method: 'POST', body: '{}' })
        setNotice('Device key saved to the DSH credential store.')
        if (props.onRefresh) props.onRefresh()
      } catch (reason) {
        setError(reason && reason.message ? reason.message : String(reason))
      } finally {
        setBusy(false)
      }
    }

    function copyBase() {
      copyText(provider.baseURL || '').then(function () {
        setCopied(true)
        setTimeout(function () { setCopied(false) }, 1600)
      }).catch(function () {})
    }

    return h('section', { className: 'tiiny-card' },
      h('div', { className: 'tiiny-card-head' },
        h('div', null,
          h('h3', { className: 'tiiny-card-title' }, 'Model provider'),
          h('div', { className: 'tiiny-card-note' }, 'Tiiny is registered in DSH as the custom OpenAI-compatible route “tiiny”.')
        ),
        h(Pill, { state: credential.configured ? 'unlocked' : 'missing' }, credential.configured ? 'Key stored' : 'Key missing')
      ),
      h('dl', { className: 'tiiny-kv' },
        h('dt', null, 'Provider ID'),
        h('dd', { className: 'tiiny-mono' }, provider.id || 'tiiny'),
        h('dt', null, 'Model'),
        h('dd', { className: 'tiiny-mono' }, provider.model || '—'),
        h('dt', null, 'Base URL'),
        h('dd', null, h('div', { className: 'tiiny-secret' },
          h(CodeLine, { value: provider.baseURL || '', onCopy: copyBase, copied: copied }, h('span', { className: 'tiiny-mono' }, provider.baseURL || '—'))
        )),
        h('dt', null, 'Credential'),
        h('dd', { className: 'tiiny-mono' }, (provider.credentialRef || 'TIINY_API_KEY') + (credential.source ? ' · ' + (credential.source === 'file' ? 'stored' : credential.source) : ''))
      ),
      h('p', { className: 'tiiny-note', style: { marginTop: '10px' } },
        credential.configured
          ? 'The provider key is stored in DSH credentials. Edit the route or its models from Settings → Models → Tiiny Pocket.'
          : 'Save the device auth key into DSH credentials so the Tiiny provider can authenticate without an env file.'
      ),
      error ? h('div', { className: 'tiiny-error', style: { marginTop: '10px' } }, error) : null,
      notice ? h('div', { className: 'tiiny-ok', style: { marginTop: '10px' } }, notice) : null,
      h('div', { className: 'tiiny-actions', style: { marginTop: '10px' } },
        h('button', { type: 'button', className: 'tiiny-btn primary', disabled: busy, onClick: sync },
          busy ? h('span', { className: 'tiiny-spin' }) : null,
          busy ? 'Saving…' : (credential.configured ? 'Re-sync device key' : 'Save device key')
        )
      )
    )
  }

  function TiinyProviderCard(props) {
    if (!props || !props.provider || props.provider.provider !== 'tiiny') return null
    return h(TiinyProviderCardInner, props)
  }

  function TiinyProviderCardInner(props) {
    var summary = useSummary()
    var data = summary.data
    var provider = (data && data.provider) || {}
    var credential = provider.credential || {}
    var _busy = useState(false), busy = _busy[0], setBusy = _busy[1]
    var _notice = useState(null), notice = _notice[0], setNotice = _notice[1]
    var _error = useState(null), error = _error[0], setError = _error[1]

    async function sync() {
      setBusy(true)
      setError(null)
      setNotice(null)
      try {
        await request('/provider/key', { method: 'POST', body: '{}' })
        setNotice('Device key saved.')
        summary.reload(true)
      } catch (reason) {
        setError(reason && reason.message ? reason.message : String(reason))
      } finally {
        setBusy(false)
      }
    }

    var authState = data && data.auth ? data.auth.state : 'missing'
    var model = provider.model || (data && data.device && data.device.loadedModel) || 'No model loaded'
    var deviceName = data && data.device ? [data.device.name, data.device.connection].filter(Boolean).join(' · ') : 'Tiiny Pocket'

    return h('div', { className: 'tiiny-models-extra' },
      h('div', { className: 'tiiny-models-extra-main' },
        h('div', { className: 'tiiny-models-extra-title' }, 'Tiiny device'),
        h('div', { className: 'tiiny-models-extra-sub' },
          deviceName + ' · ' + model + ' · ' + (authState === 'unlocked' ? 'unlocked' : authState) + ' · key ' + (credential.configured ? 'saved' : 'missing')
        ),
        error ? h('div', { className: 'tiiny-error', style: { marginTop: '8px' } }, error) : null,
        notice ? h('div', { className: 'tiiny-ok', style: { marginTop: '8px' } }, notice) : null
      ),
      h('button', { type: 'button', className: 'tiiny-btn small primary', disabled: busy, onClick: sync },
        busy ? h('span', { className: 'tiiny-spin' }) : null,
        busy ? 'Saving…' : 'Use device key'
      )
    )
  }

  /**
   * Voice studio: read saved voices, describe a new one, speak a line in it.
   * Synthesis uses the same host tools the agent has (tiiny_speech_design), so
   * the voice it saves is the one every later call and the agent can reuse.
   */
  function VoiceStudioCard() {
    var _voices = useState(null), voices = _voices[0], setVoices = _voices[1]
    var _error = useState(null), error = _error[0], setError = _error[1]
    var _busy = useState(false), busy = _busy[0], setBusy = _busy[1]
    var _text = useState('Whenever you are ready, we can begin the tour.'), text = _text[0], setText = _text[1]
    var _describe = useState(''), describe = _describe[0], setDescribe = _describe[1]
    var _name = useState(''), name = _name[0], setName = _name[1]
    var _format = useState('mp3'), format = _format[0], setFormat = _format[1]
    var _result = useState(null), result = _result[0], setResult = _result[1]
    var _selected = useState(null), selected = _selected[0], setSelected = _selected[1]

    function reload() {
      request('/voices').then(function (data) {
        setVoices((data && data.voices) || [])
        setError(null)
      }).catch(function (cause) { setError(cause && cause.message ? cause.message : String(cause)) })
    }

    useEffect(function () { reload() }, [])

    function loadSaved(voice) {
      setSelected(voice.slug)
      setName(voice.slug)
      setDescribe(voice.description || '')
      setResult(null)
    }

    function speak() {
      if (busy) return
      setBusy(true)
      setError(null)
      setResult(null)
      request('/speak', {
        method: 'POST',
        body: JSON.stringify({
          text: text,
          describe: describe.trim() || undefined,
          name: name.trim() || undefined,
          voice: !describe.trim() && name.trim() ? name.trim() : undefined,
          format: format,
          background: false
        })
      }).then(function (data) {
        setResult(data)
        if (data && data.voice) { setSelected(data.voice); reload() }
      }).catch(function (cause) {
        setError(cause && cause.message ? cause.message : String(cause))
      }).then(function () { setBusy(false) })
    }

    var canSpeak = text.trim().length > 0 && (describe.trim().length > 0 || name.trim().length > 0)

    return h('section', { className: 'tiiny-card tiiny-voice' },
      h('div', { className: 'tiiny-card-head' },
        h('h3', { className: 'tiiny-card-title' }, 'Voice studio'),
        h('div', { className: 'tiiny-card-note' }, 'Describe a voice, save it, reuse it by name')
      ),
      (voices || []).length > 0
        ? h('div', null, (voices || []).map(function (voice) {
          return h('button', {
            key: voice.slug,
            type: 'button',
            className: 'tiiny-voice-chip',
            'aria-pressed': selected === voice.slug ? 'true' : 'false',
            title: voice.description || '',
            onClick: function () { loadSaved(voice) }
          }, voice.slug + (voice.description ? ' · ' + voice.description.slice(0, 42) + (voice.description.length > 42 ? '…' : '') : ''))
        }))
        : h('div', { className: 'tiiny-card-note' },
          error ? 'Could not read saved voices: ' + error : voices ? 'No saved voices yet — describe one below.' : 'Loading saved voices…'),
      h('div', { className: 'tiiny-voice-form' },
        h('input', {
          className: 'tiiny-voice-input',
          placeholder: 'Voice name, e.g. narrator-alto (leave empty for a one-off audition)',
          value: name,
          onChange: function (event) { setName(event.target.value) }
        }),
        h('textarea', {
          className: 'tiiny-voice-textarea',
          placeholder: 'Describe the voice — gender, age, timbre, pace, accent, emotion. e.g. "A warm mature woman, low smoky alto, slow and deliberate, reassuring."',
          value: describe,
          onChange: function (event) { setDescribe(event.target.value) }
        }),
        h('textarea', {
          className: 'tiiny-voice-textarea',
          placeholder: 'What should it say?',
          value: text,
          onChange: function (event) { setText(event.target.value) }
        }),
        h('div', { className: 'tiiny-actions' },
          h('button', { type: 'button', className: 'tiiny-btn primary', disabled: busy || !canSpeak, onClick: speak },
            busy ? h('span', { className: 'tiiny-spin' }) : null,
            busy ? 'Speaking…' : describe.trim() ? 'Design & speak' : 'Speak'),
          h('select', { className: 'tiiny-voice-input', style: { width: 'auto' }, value: format, onChange: function (event) { setFormat(event.target.value) } },
            h('option', { value: 'mp3' }, 'MP3'), h('option', { value: 'wav' }, 'WAV'), h('option', { value: 'flac' }, 'FLAC'), h('option', { value: 'ogg' }, 'OGG')),
          describe.trim()
            ? h('button', { type: 'button', className: 'tiiny-btn', onClick: function () { setDescribe('') } }, 'Use saved voice')
            : null
        )
      ),
      busy ? h('div', { className: 'tiiny-card-note' }, 'Designing and rendering on the device — this can take up to a minute on first use while the model loads.') : null,
      result && result.status === 'completed'
        ? h('div', { className: 'tiiny-audio' },
          h(TiinyAudioPlayer, { path: result.path }),
          h('div', { className: 'tiiny-audio-meta' },
            result.model ? h('span', null, result.model) : null,
            result.seconds ? h('span', null, formatSeconds(result.seconds)) : null,
            result.voice ? h(Pill, { state: 'unlocked' }, 'saved: ' + result.voice) : null))
        : null,
      result && (result.notes || []).length > 0
        ? h('div', { style: { marginTop: '8px' } }, result.notes.map(function (note, index) { return h('div', { key: index, className: 'tiiny-card-note' }, note) }))
        : null
    )
  }

  /**
   * Shared page shell for every Tiiny settings section: the summary poll, the
   * device header with lock state and Refresh, and the action feedback row.
   * `render` receives the loaded payload and the model-action helpers, so each
   * section shows only its own cards while behaving exactly like the others.
   */
  function TiinyPage(props) {
    var summary = useSummary()
    var data = summary.data
    var _busy = useState(null), busy = _busy[0], setBusy = _busy[1]
    var _actionError = useState(null), actionError = _actionError[0], setActionError = _actionError[1]
    var _actionNotice = useState(null), actionNotice = _actionNotice[0], setActionNotice = _actionNotice[1]
    var _showLogin = useState(false), showLogin = _showLogin[0], setShowLogin = _showLogin[1]

    async function runModel(action, model) {
      setBusy(model)
      setActionError(null)
      setActionNotice(null)
      try {
        await request(action, { method: 'POST', body: JSON.stringify({ model: model }) })
        setActionNotice(action === '/load' ? 'Loading ' + model + '…' : 'Unloaded ' + model + '.')
        setTimeout(function () { summary.reload(true) }, 400)
      } catch (reason) {
        setActionError(reason && reason.message ? reason.message : String(reason))
      } finally {
        setBusy(null)
      }
    }

    async function unloadAll() {
      if (!window.confirm('Unload every running model on the Tiiny?')) return
      setBusy('all')
      setActionError(null)
      setActionNotice(null)
      try {
        await request('/unload', { method: 'POST', body: JSON.stringify({ model: 'all' }) })
        setActionNotice('Unloaded all models.')
        setTimeout(function () { summary.reload(true) }, 400)
      } catch (reason) {
        setActionError(reason && reason.message ? reason.message : String(reason))
      } finally {
        setBusy(null)
      }
    }

    if (!data && summary.loading) {
      return h('div', { className: 'tiiny-page' },
        h('div', { className: 'tiiny-head' }, h('div', null, h('h2', { className: 'tiiny-title' }, props.title || 'Tiiny Pocket'), h('p', { className: 'tiiny-sub' }, 'Connecting to the device…'))),
        h('section', { className: 'tiiny-card' }, h('div', { className: 'tiiny-empty' }, 'Loading device status…'))
      )
    }

    if (!data) {
      return h('div', { className: 'tiiny-page' },
        h('div', { className: 'tiiny-head' },
          h('div', null, h('h2', { className: 'tiiny-title' }, props.title || 'Tiiny Pocket'), h('p', { className: 'tiiny-sub' }, props.subtitle || 'Device panel')),
          h('button', { type: 'button', className: 'tiiny-btn primary', onClick: function () { summary.reload(false) } }, 'Retry')
        ),
        h('section', { className: 'tiiny-card' },
          h('div', { className: 'tiiny-error' }, summary.error || 'Could not load Tiiny status.')
        )
      )
    }

    var auth = data.auth || {}
    var state = auth.state || 'missing'
    var lastUpdated = summary.updated ? new Date(summary.updated).toLocaleTimeString() : '—'

    return h('div', { className: 'tiiny-page' },
      h('div', { className: 'tiiny-head' },
        h('div', null,
          h('h2', { className: 'tiiny-title' }, props.title || 'Tiiny Pocket'),
          h('p', { className: 'tiiny-sub' }, [data.device && data.device.name, data.device && data.device.id, data.device && data.device.connection].filter(Boolean).join(' · ') + ' · updated ' + lastUpdated)
        ),
        h('div', { className: 'tiiny-actions' },
          h(Pill, { state: state }, state === 'unlocked' ? 'Unlocked' : state === 'locked' ? 'Locked' : state === 'missing' ? 'No credential' : state === 'unreachable' ? 'Unreachable' : state),
          h('button', { type: 'button', className: 'tiiny-btn', disabled: summary.loading, onClick: function () { summary.reload(false) } },
            summary.loading ? h('span', { className: 'tiiny-spin' }) : null,
            summary.loading ? 'Refreshing…' : 'Refresh')
        )
      ),
      summary.error ? h('div', { className: 'tiiny-error' }, summary.error) : null,
      actionError ? h('div', { className: 'tiiny-error' }, actionError) : null,
      actionNotice ? h('div', { className: 'tiiny-ok' }, actionNotice) : null,
      props.render({
        data: data,
        state: state,
        busy: busy,
        summary: summary,
        showLogin: showLogin,
        onToggleLogin: function () { setShowLogin(!showLogin) },
        onReload: function (quiet) { summary.reload(quiet !== false) },
        onLoad: function (model) { runModel('/load', model) },
        onUnload: function (model) { runModel('/unload', model) },
        onUnloadAll: unloadAll,
      })
    )
  }

  /** Overview: device health at a glance. */
  function TiinyOverviewSection() {
    return h(TiinyPage, {
      title: 'Tiiny Pocket',
      render: function (page) {
        return h('div', null,
          h(StatusCard, { data: page.data, busy: page.busy, onUnload: page.onUnload }),
          h(ConnectionCard, { data: page.data }))
      },
    })
  }

  /**
   * One merged grid for models and storage: state, size, NPU, and last use in
   * sortable columns, with per-row Load/Unload/Delete and the device-wide
   * controls (transfers, firmware, prune, import) above it.
   */
  function TiinyModelsSection() {
    return h(TiinyPage, {
      title: 'Tiiny models',
      render: function (page) {
        return h(ModelGrid, {
          models: page.data.models || [],
          running: page.data.status && page.data.status.running,
          npu: page.data.status && page.data.status.npu,
          busy: page.busy,
          onLoad: page.onLoad,
          onUnload: page.onUnload,
          onUnloadAll: page.onUnloadAll,
        })
      },
    })
  }

  /** Voice: describe, save, and reuse voices on the device. */
  function TiinyVoiceSection() {
    return h(TiinyPage, {
      title: 'Tiiny voice',
      render: function () { return h(VoiceStudioCard) },
    })
  }

  /**
   * Tool defaults: what the image, 3D, and speech tools use when the agent does
   * not pass a value. Image size is per model, with the device's own recommended
   * resolution shown next to the field — this firmware documents one per model
   * (Qwen-Image 2048x2048, Z-Image 512x512), so the default is a device fact.
   */
  function TiinyDefaultsSection() {
    var stateHook = useState(null), state = stateHook[0], setState = stateHook[1]
    var errHook = useState(null), error = errHook[0], setError = errHook[1]
    var busyHook = useState(false), busy = busyHook[0], setBusy = busyHook[1]
    var noticeHook = useState(null), notice = noticeHook[0], setNotice = noticeHook[1]

    function load() {
      request('/defaults').then(function (data) {
        setState(data)
        setError(null)
      }).catch(function (cause) { setError(cause && cause.message ? cause.message : String(cause)) })
    }
    useEffect(function () { load() }, [])

    function setImageSize(model, value) {
      var next = Object.assign({}, state.imageDefaults)
      if (value && value !== 'auto') next[model] = value
      else delete next[model]
      setState(Object.assign({}, state, { imageDefaults: next }))
    }
    function setThreeDPart(patch) { setState(Object.assign({}, state, { threeD: Object.assign({}, state.threeD, patch) })) }
    function setSpeechPart(patch) { setState(Object.assign({}, state, { speech: Object.assign({}, state.speech, patch) })) }

    function save() {
      setBusy(true); setNotice(null); setError(null)
      request('/defaults', {
        method: 'POST',
        body: JSON.stringify({ imageDefaults: state.imageDefaults, threeD: state.threeD, speech: state.speech }),
      }).then(function () {
        setNotice('Saved. New tool calls use these defaults; no restart needed.')
      }).catch(function (cause) {
        setError(cause && cause.message ? cause.message : String(cause))
      }).then(function () { setBusy(false) })
    }

    if (!state && !error) return h('div', { className: 'tiiny-page' }, h('section', { className: 'tiiny-card' }, h('div', { className: 'tiiny-empty' }, 'Loading defaults…')))
    if (!state) return h('div', { className: 'tiiny-page' }, h('section', { className: 'tiiny-card' }, h('div', { className: 'tiiny-error' }, error)))

    var rows = state.imageModels || []
    return h('div', { className: 'tiiny-page' },
      h('div', { className: 'tiiny-head' },
        h('div', null,
          h('h2', { className: 'tiiny-title' }, 'Tiiny defaults'),
          h('p', { className: 'tiiny-sub' }, 'What the tools use when the agent leaves a value out')),
        h('button', { type: 'button', className: 'tiiny-btn primary', disabled: busy, onClick: save }, busy ? 'Saving…' : 'Save defaults')),

      h('section', { className: 'tiiny-card' },
        h('div', { className: 'tiiny-card-head' },
          h('h3', { className: 'tiiny-card-title' }, 'Image size'),
          h('div', { className: 'tiiny-card-note' }, 'Per model. The recommendation comes from the model\'s own description on the device.')),
        rows.length === 0
          ? h('div', { className: 'tiiny-empty' }, 'No image model installed.')
          : h('div', null, rows.map(function (m) {
            var chosen = (state.imageDefaults && state.imageDefaults[m.model]) || ''
            var options = ['auto'].concat(m.verified || [])
            if (m.recommended && options.indexOf(m.recommended) < 0) options.push(m.recommended)
            return h('div', { className: 'tiiny-row', key: m.model },
              h('div', { className: 'tiiny-row-main' },
                h('div', { className: 'tiiny-row-title', title: m.model }, m.name),
                h('div', { className: 'tiiny-row-sub' },
                  m.recommended ? 'recommended ' + m.recommended : 'no documented recommendation',
                  m.canEdit ? ' · can edit' : '')),
              h('select', {
                className: 'tiiny-voice-input', style: { width: 'auto' }, value: chosen,
                onChange: function (event) { setImageSize(m.model, event.target.value) },
              }, options.map(function (size) {
                return h('option', { key: size, value: size === 'auto' ? '' : size },
                  size === 'auto' ? 'Model default' : size + (size === m.recommended ? ' (recommended)' : ''))
              })))
          }))),

      h('section', { className: 'tiiny-card' },
        h('div', { className: 'tiiny-card-head' }, h('h3', { className: 'tiiny-card-title' }, 'Image to 3D')),
        h('div', { className: 'tiiny-row' },
          h('div', { className: 'tiiny-row-main' },
            h('div', { className: 'tiiny-row-title' }, 'Quality'),
            h('div', { className: 'tiiny-row-sub' }, 'Default tier when the agent does not name one')),
          h('select', {
            className: 'tiiny-voice-input', style: { width: 'auto' }, value: state.threeD.quality,
            onChange: function (event) { setThreeDPart({ quality: event.target.value }) },
          }, ['fast', 'balance', 'quality'].map(function (q) { return h('option', { key: q, value: q }, q) }))),
        h('div', { className: 'tiiny-row' },
          h('div', { className: 'tiiny-row-main' },
            h('div', { className: 'tiiny-row-title' }, 'Pre-process input'),
            h('div', { className: 'tiiny-row-sub' }, 'Normalize contrast and isolate the subject before the 3D stages')),
          h('button', {
            type: 'button', className: 'tiiny-btn small' + (state.threeD.preprocess ? ' primary' : ''),
            onClick: function () { setThreeDPart({ preprocess: !state.threeD.preprocess }) },
          }, state.threeD.preprocess ? 'On' : 'Off'))),

      h('section', { className: 'tiiny-card' },
        h('div', { className: 'tiiny-card-head' }, h('h3', { className: 'tiiny-card-title' }, 'Speech')),
        h('div', { className: 'tiiny-row' },
          h('div', { className: 'tiiny-row-main' },
            h('div', { className: 'tiiny-row-title' }, 'Audio format'),
            h('div', { className: 'tiiny-row-sub' }, 'Used when a speech call does not ask for one')),
          h('select', {
            className: 'tiiny-voice-input', style: { width: 'auto' }, value: state.speech.format,
            onChange: function (event) { setSpeechPart({ format: event.target.value }) },
          }, ['wav', 'mp3', 'flac', 'ogg'].map(function (f) { return h('option', { key: f, value: f }, f.toUpperCase()) }))),
        h('div', { className: 'tiiny-row' },
          h('div', { className: 'tiiny-row-main' },
            h('div', { className: 'tiiny-row-title' }, 'Speed'),
            h('div', { className: 'tiiny-row-sub' }, 'Supertonic honors this; the Qwen3 TTS runtimes ignore it')),
          h('select', {
            className: 'tiiny-voice-input', style: { width: 'auto' }, value: state.speech.speed === null ? '' : String(state.speech.speed),
            onChange: function (event) { setSpeechPart({ speed: event.target.value === '' ? null : Number(event.target.value) }) },
          }, [['', 'Model natural'], ['0.8', '0.8×'], ['1', '1.0×'], ['1.2', '1.2×'], ['1.5', '1.5×'], ['2', '2.0×']].map(function (pair) {
            return h('option', { key: pair[0], value: pair[0] }, pair[1])
          })))),

      notice ? h('div', { className: 'tiiny-ok' }, notice) : null,
      error ? h('div', { className: 'tiiny-error' }, error) : null)
  }

  /** Connection and access: credentials, sign-in, and the provider route. */
  function TiinyAccessSection() {
    return h(TiinyPage, {
      title: 'Tiiny connection',
      render: function (page) {
        return h('div', null,
          h(AuthCard, {
            data: page.data,
            onRefresh: function () { page.onReload(true) },
            showLogin: page.showLogin || page.state === 'missing',
            onToggleLogin: page.onToggleLogin,
          }),
          h(ProviderCard, { data: page.data, onRefresh: function () { page.onReload(true) } }))
      },
    })
  }


  // -------------------------------------------------------------------------
  // Conversation model switches: load the selected Tiiny model on the device,
  // and offer loaded models to unload when there is not enough NPU room.
  // -------------------------------------------------------------------------

  var loadNoticeState = null
  var loadNoticeListeners = []
  var loadNoticeSeq = 0

  function publishLoadNotice(next) {
    loadNoticeState = next ? Object.assign({ seq: ++loadNoticeSeq }, next) : null
    loadNoticeListeners.slice().forEach(function (listener) { listener() })
  }

  function subscribeLoadNotice(listener) {
    loadNoticeListeners.push(listener)
    return function () {
      var index = loadNoticeListeners.indexOf(listener)
      if (index >= 0) loadNoticeListeners.splice(index, 1)
    }
  }

  var ensureGeneration = 0

  function handleEnsureResult(result) {
    if (result && result.state === 'ready') {
      publishLoadNotice({
        kind: 'ready',
        model: result.model,
        displayName: result.displayName || result.model,
        alreadyRunning: !!result.alreadyRunning,
        evicted: result.evicted || []
      })
    } else if (result && result.state === 'needs-room') {
      publishLoadNotice({
        kind: 'needs-room',
        model: result.model,
        displayName: result.displayName || result.model,
        error: result.error || null,
        requiredNpu: result.requiredNpu,
        availableNpu: result.availableNpu,
        running: result.running || []
      })
    } else {
      publishLoadNotice({
        kind: 'error',
        model: (result && result.model) || '',
        message: (result && result.error) || 'The model could not be loaded.'
      })
    }
  }

  function ensureTiinyModel(model, unload) {
    var generation = ++ensureGeneration
    publishLoadNotice({ kind: 'loading', model: model, unloading: (unload && unload.length) ? unload.slice() : null })
    return request('/ensure', { method: 'POST', body: JSON.stringify({ model: model, unload: unload || [] }) })
      .then(function (result) {
        if (generation !== ensureGeneration) return null
        handleEnsureResult(result)
        return result
      })
      .catch(function (error) {
        if (generation !== ensureGeneration) return null
        publishLoadNotice({ kind: 'error', model: model, message: error && error.message ? error.message : String(error) })
        return null
      })
  }

  function MakeRoomCard(props) {
    var notice = props.notice
    var _selected = useState([]), selected = _selected[0], setSelected = _selected[1]
    var _busy = useState(false), busy = _busy[0], setBusy = _busy[1]

    useEffect(function () { setSelected([]) }, [notice.seq])

    function toggle(id) {
      setSelected(function (current) {
        return current.indexOf(id) >= 0
          ? current.filter(function (value) { return value !== id })
          : current.concat([id])
      })
    }

    var required = Number(notice.requiredNpu)
    var available = Number(notice.availableNpu)
    var freed = notice.running.reduce(function (total, row) {
      return selected.indexOf(row.model_id) >= 0 ? total + (Number(row.npu_usage) || 0) : total
    }, 0)
    var enough = !Number.isFinite(required) || !Number.isFinite(available) || freed + available >= required

    function proceed() {
      setBusy(true)
      ensureTiinyModel(notice.model, selected).then(function () { setBusy(false) })
    }

    return h('div', { className: 'tiiny-notice', role: 'alertdialog', 'aria-label': 'Make room on the Tiiny' },
      h('div', { className: 'tiiny-notice-head' }, 'Can’t load ' + (notice.displayName || notice.model)),
      h('div', { className: 'tiiny-notice-sub' },
        Number.isFinite(required) && Number.isFinite(available)
          ? 'It needs ' + required + '% NPU but only ' + available + '% is free. Unload models to make room, then it loads automatically.'
          : 'The device could not load it. Unload models to make room, then it loads automatically.'
      ),
      notice.error ? h('div', { className: 'tiiny-error', style: { marginTop: '8px' } }, notice.error) : null,
      notice.running.length === 0
        ? h('div', { className: 'tiiny-notice-sub' }, 'No other models are loaded right now.')
        : h('div', { className: 'tiiny-notice-list' }, notice.running.map(function (row) {
          var checked = selected.indexOf(row.model_id) >= 0
          return h('label', { className: 'tiiny-notice-row', key: row.model_id },
            h('input', { type: 'checkbox', checked: checked, disabled: busy, onChange: function () { toggle(row.model_id) } }),
            h('div', { className: 'tiiny-notice-row-main' },
              h('div', { className: 'tiiny-notice-row-title', title: row.model_id }, row.display_name || row.model_id),
              h('div', { className: 'tiiny-notice-row-sub' },
                [row.type, row.active_request_count > 0 ? 'in use now' : null].filter(Boolean).join(' · ') || 'loaded')
            ),
            h('span', { className: 'tiiny-notice-npu' }, row.npu_usage != null ? row.npu_usage + '% NPU' : '')
          )
        })),
      !enough && selected.length > 0
        ? h('div', { className: 'tiiny-notice-sub' }, 'Selection frees ' + freed + '% NPU — still short of ' + required + '%. You can try anyway; the device may evict idle models itself.')
        : null,
      h('div', { className: 'tiiny-notice-actions' },
        h('button', {
          type: 'button',
          className: 'tiiny-btn primary',
          disabled: busy || selected.length === 0 || notice.running.length === 0,
          onClick: proceed
        },
          busy ? h('span', { className: 'tiiny-spin' }) : null,
          busy ? 'Unloading…' : selected.length > 0 ? 'Unload ' + selected.length + ' & load' : 'Unload & load'),
        h('button', { type: 'button', className: 'tiiny-btn', disabled: busy, onClick: function () { publishLoadNotice(null) } }, 'Cancel')
      )
    )
  }

  function TiinyLoadNotice() {
    var _notice = useState(loadNoticeState), notice = _notice[0], setNotice = _notice[1]

    useEffect(function () {
      return subscribeLoadNotice(function () { setNotice(loadNoticeState) })
    }, [])

    useEffect(function () {
      if (!notice || notice.kind !== 'ready') return undefined
      var seq = notice.seq
      var timer = setTimeout(function () {
        if (loadNoticeState && loadNoticeState.seq === seq) publishLoadNotice(null)
      }, 6000)
      return function () { clearTimeout(timer) }
    }, [notice ? notice.seq : 0, notice ? notice.kind : ''])

    if (!notice) return null

    if (notice.kind === 'needs-room') return h(MakeRoomCard, { notice: notice })

    if (notice.kind === 'loading') {
      return h('div', { className: 'tiiny-notice', role: 'status' },
        h('div', { className: 'tiiny-notice-head' }, h('span', { className: 'tiiny-spin' }), 'Loading ' + notice.model + ' on Tiiny Pocket…'),
        notice.unloading
          ? h('div', { className: 'tiiny-notice-sub' }, 'Unloading first: ' + notice.unloading.join(', '))
          : h('div', { className: 'tiiny-notice-sub' }, 'The conversation continues with this model once it is ready.')
      )
    }

    if (notice.kind === 'ready') {
      return h('div', { className: 'tiiny-notice', role: 'status' },
        h('div', { className: 'tiiny-notice-head' },
          h(Pill, { state: 'unlocked' }, 'Ready'),
          (notice.displayName || notice.model) + (notice.alreadyRunning ? ' is already loaded.' : ' is loaded on the Tiiny.')),
        notice.evicted && notice.evicted.length > 0
          ? h('div', { className: 'tiiny-notice-sub' }, 'The device unloaded to make room: ' + notice.evicted.join(', '))
          : null,
        h('div', { className: 'tiiny-notice-actions' },
          h('button', { type: 'button', className: 'tiiny-btn small', onClick: function () { publishLoadNotice(null) } }, 'Dismiss'))
      )
    }

    return h('div', { className: 'tiiny-notice', role: 'alert' },
      h('div', { className: 'tiiny-notice-head' }, 'Tiiny model switch failed'),
      h('div', { className: 'tiiny-error', style: { marginTop: '8px' } }, notice.message),
      h('div', { className: 'tiiny-notice-actions' },
        notice.model
          ? h('button', { type: 'button', className: 'tiiny-btn primary', onClick: function () { ensureTiinyModel(notice.model) } }, 'Retry')
          : null,
        h('button', { type: 'button', className: 'tiiny-btn', onClick: function () { publishLoadNotice(null) } }, 'Dismiss'))
    )
  }

  /**
   * Watch every open conversation's durable model selection. When it switches
   * to a Tiiny model, ask the host to load that model on the device. The first
   * observation only records a baseline, so opening a session never loads.
   */
  function watchModelSelections(ctx, onTiinySelect) {
    var attached = Object.create(null)
    var seen = Object.create(null)
    var retentionStops = Object.create(null)

    function keyOf(selection) { return selection ? selection.provider + '/' + selection.model : null }

    function selectionFromFace(face) {
      var snapshot = face.getSnapshot()
      if (!snapshot) return null
      return snapshot.next || snapshot.lastUsed || null
    }

    function detach(id) {
      var record = attached[id]
      if (record) {
        try { record.stop() } catch (_) { /* already disposed */ }
        delete attached[id]
      }
      delete seen[id]
    }

    function attach(id) {
      if (attached[id]) return
      var binding = ctx.sessions.binding(id)
      if (!binding) return
      var face = binding.session.projections.faceOf('modelSelection')
      seen[id] = keyOf(selectionFromFace(face))
      var stop = face.subscribe(function () {
        if (!attached[id]) return
        var selection = selectionFromFace(face)
        var key = keyOf(selection)
        if (key === seen[id]) return
        seen[id] = key
        if (selection && selection.provider === 'tiiny' && selection.model) onTiinySelect(selection.model)
      })
      attached[id] = { stop: stop, binding: binding }
      if (retentionStops[id]) {
        retentionStops[id]()
        delete retentionStops[id]
      }
    }

    function sync() {
      var byId = (ctx.sessions.list.getSnapshot() || {}).byId || {}
      Object.keys(attached).forEach(function (id) {
        var binding = ctx.sessions.binding(id)
        if (!byId[id] || !binding || binding !== attached[id].binding) detach(id)
      })
      Object.keys(byId).forEach(function (id) {
        if (attached[id]) return
        if (ctx.sessions.binding(id)) { attach(id); return }
        if (!retentionStops[id]) {
          retentionStops[id] = ctx.sessions.retainInfo(id).subscribe(function () {
            if (ctx.sessions.binding(id)) attach(id)
          })
        }
      })
      Object.keys(retentionStops).forEach(function (id) {
        if (!byId[id]) {
          retentionStops[id]()
          delete retentionStops[id]
        }
      })
    }

    var stopList = ctx.sessions.list.subscribe(sync)
    var stopReset = ctx.on('connection/reset', function () {
      Object.keys(attached).forEach(detach)
      sync()
    })
    sync()
    return function () {
      stopList()
      stopReset()
      Object.keys(attached).forEach(detach)
      Object.keys(retentionStops).forEach(function (id) {
        retentionStops[id]()
        delete retentionStops[id]
      })
    }
  }

  // -------------------------------------------------------------------------
  // Inline image results for the Tiiny image tools in the conversation.
  // -------------------------------------------------------------------------

  /** One durable attachment rendered through the Chat-supplied authorized loader. */
  function TiinyToolImage(props) {
    var attachment = props.attachment
    var loadImage = props.loadImage
    var _url = useState(function () {
      return loadImage && loadImage.peek ? loadImage.peek(attachment) || null : null
    }), url = _url[0], setUrl = _url[1]
    var _failed = useState(false), failed = _failed[0], setFailed = _failed[1]
    var _full = useState(false), full = _full[0], setFull = _full[1]

    useEffect(function () {
      if (!loadImage) { setFailed(true); return undefined }
      var cached = loadImage.peek ? loadImage.peek(attachment) : undefined
      if (cached) { setUrl(cached); return undefined }
      var alive = true
      loadImage(attachment).then(function (value) {
        if (alive) setUrl(value)
      }).catch(function () {
        if (alive) setFailed(true)
      })
      return function () { alive = false }
    }, [attachment && attachment.attachmentId])

    if (failed) {
      return h('div', { className: 'tiiny-toolrow-note' }, 'The image could not be loaded for display; the saved file is at the path above.')
    }
    if (!url) {
      return h('div', { className: 'tiiny-toolimg-loading' }, h('span', { className: 'tiiny-spin' }), 'Loading image…')
    }
    return h('img', {
      className: clsx('tiiny-toolimg', props.compact && 'thumb', full && 'full'),
      src: url,
      alt: attachment.name || 'Tiiny image',
      title: full ? 'Click to fit' : 'Click for full size',
      onClick: function () { setFull(!full) }
    })
  }

  /** Split the model-facing envelope into human path/notes and keep other text. */
  // Every tag the model-facing envelope can carry. Anything in this list is
  // consumed and never shown raw: a background job used to print
  // "<job>…</job><status>running</status>" straight into the card.
  var ENVELOPE_TAGS = ['type', 'path', 'model', 'name', 'job', 'jobid', 'status', 'content', 'kind', 'prompt', 'note']

  function envelopeParts(texts) {
    var out = { path: null, model: null, job: null, status: null, content: null, notes: [], extra: [] }
    texts.forEach(function (raw) {
      var text = String(raw ?? '')
      var pick = function (tag) {
        var match = new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>').exec(text)
        return match ? match[1].trim() : null
      }
      var path = pick('path')
      var model = pick('model')
      var job = pick('job') ?? pick('jobid')
      var status = pick('status')
      var content = pick('content')
      if (path) out.path = path
      if (model) out.model = model
      if (job) out.job = job
      if (status) out.status = status
      if (content) out.content = content
      var note
      var re = /<note>([\s\S]*?)<\/note>/g
      while ((note = re.exec(text)) !== null) out.notes.push(note[1])
      // Whatever is left once the tags are gone is prose worth showing.
      var stripped = text
      for (var i = 0; i < ENVELOPE_TAGS.length; i++) {
        var tag = ENVELOPE_TAGS[i]
        stripped = stripped.replace(new RegExp('<' + tag + '>[\\s\\S]*?</' + tag + '>', 'g'), '')
      }
      stripped = stripped.replace(/<\/?[a-z][a-z0-9_]*>/gi, '').replace(/\n{3,}/g, '\n\n').trim()
      if (stripped) out.extra.push(stripped)
    })
    return out
  }

  function TiinyImageToolView(props) {
    var phase = props.phase
    var block = props.block || {}
    var isEdit = props.toolName === 'tiiny_image_edit'
    var title = isEdit ? 'Edited image' : 'Generated image'
    var call = block.call || {}
    var args = call.args || block.args || {}
    var prompt = typeof args.prompt === 'string' ? args.prompt : ''

    if (phase !== 'result') {
      return h('div', { className: 'tiiny-toolrow', role: 'status' },
        h('div', { className: 'tiiny-toolrow-head' }, h('span', { className: 'tiiny-spin' }), title + ' on Tiiny Pocket…'),
        prompt ? h('div', { className: 'tiiny-toolrow-note' }, prompt) : null
      )
    }

    var content = Array.isArray(block.content) ? block.content : []
    var images = content.filter(function (part) { return part && part.type === 'image' && part.attachment })
    var texts = content.filter(function (part) { return part && part.type === 'text' && typeof part.text === 'string' })
      .map(function (part) { return part.text })
    var parts = envelopeParts(texts)
    var path = parts.path || (block.meta && typeof block.meta.path === 'string' ? block.meta.path : null)

    // The background-job envelope: the image is still being made.
    var runningJob = parts.job && (!parts.status || /^(running|queued|starting|in_progress)$/i.test(parts.status))
    if (runningJob && images.length === 0) {
      return h('div', { className: 'tiiny-toolrow', role: 'status' },
        h('div', { className: 'tiiny-toolrow-head' },
          h('span', { className: 'tiiny-spin' }),
          title + ' on Tiiny Pocket…',
          parts.model ? h(Pill, { state: 'unlocked' }, parts.model) : null
        ),
        prompt ? h('div', { className: 'tiiny-toolrow-note' }, prompt) : null,
        h('div', { className: 'tiiny-toolrow-note' },
          parts.content || 'Generating in the background; the finished image is posted here when it is ready.'),
        parts.job ? h('div', { className: 'tiiny-toolrow-path' }, 'job ' + parts.job) : null
      )
    }

    if (block.isError) {
      return h('div', { className: 'tiiny-toolrow' },
        h('div', { className: 'tiiny-toolrow-head' }, title + ' failed'),
        h('div', { className: 'tiiny-error', style: { marginTop: '8px' } }, texts.join('\n') || 'The device could not produce the image.')
      )
    }

    return h('div', { className: 'tiiny-toolrow' },
      h('div', { className: 'tiiny-toolrow-head' },
        title,
        parts.model ? h(Pill, { state: 'unlocked' }, parts.model) : null
      ),
      prompt ? h('div', { className: 'tiiny-toolrow-note' }, prompt) : null,
      path ? h('div', { className: 'tiiny-toolrow-path' }, path) : null,
      images.map(function (part, index) {
        return h(TiinyToolImage, { key: part.attachment.attachmentId || index, attachment: part.attachment, loadImage: props.loadImage })
      }),
      images.length === 0 ? h('div', { className: 'tiiny-toolrow-note' }, 'No image was returned; see the saved path above.') : null,
      parts.notes.map(function (note, index) {
        return h('div', { className: 'tiiny-toolrow-note', key: 'note-' + index }, note)
      }),
      parts.extra.length > 0 ? h('div', { className: 'tiiny-toolrow-extra' }, parts.extra.join('\n')) : null
    )
  }

  /**
   * Artifact view for the tools that return a file and may run in the background:
   * text-to-video, text-to-3D, music. Renders a spinner while the job runs and a
   * clean path when it finishes, so `<job>`/`<status>` never reach the page.
   */
  function TiinyArtifactToolView(props) {
    var block = props.block || {}
    var call = block.call || {}
    var args = call.args || block.args || {}
    var prompt = typeof args.prompt === 'string' ? args.prompt : ''
    var titles = {
      tiiny_text_to_video: 'Video',
      tiiny_text_to_3d: '3D model from a prompt',
      tiiny_music: 'Music',
    }
    var title = titles[props.toolName] || 'Tiiny output'

    if (props.phase !== 'result') {
      return h('div', { className: 'tiiny-toolrow', role: 'status' },
        h('div', { className: 'tiiny-toolrow-head' }, h('span', { className: 'tiiny-spin' }), title + ' on Tiiny Pocket…'),
        prompt ? h('div', { className: 'tiiny-toolrow-note' }, prompt) : null
      )
    }

    var content = Array.isArray(block.content) ? block.content : []
    var texts = content.filter(function (part) { return part && part.type === 'text' && typeof part.text === 'string' })
      .map(function (part) { return part.text })
    var parts = envelopeParts(texts)
    var path = parts.path || (block.meta && typeof block.meta.path === 'string' ? block.meta.path : null)

    if (block.isError) {
      return h('div', { className: 'tiiny-toolrow' },
        h('div', { className: 'tiiny-toolrow-head' }, title + ' failed'),
        h('div', { className: 'tiiny-error', style: { marginTop: '8px' } }, parts.extra.join('\n') || 'The device could not produce this.')
      )
    }

    var stillRunning = parts.job && (!parts.status || /^(running|queued|starting|in_progress)$/i.test(parts.status)) && !path
    if (stillRunning) {
      return h('div', { className: 'tiiny-toolrow', role: 'status' },
        h('div', { className: 'tiiny-toolrow-head' },
          h('span', { className: 'tiiny-spin' }),
          title + ' rendering…',
          parts.model ? h(Pill, { state: 'unlocked' }, parts.model) : null
        ),
        prompt ? h('div', { className: 'tiiny-toolrow-note' }, prompt) : null,
        h('div', { className: 'tiiny-toolrow-note' },
          parts.content || 'Rendering in the background; the finished file appears here when it is ready.'),
        parts.job ? h('div', { className: 'tiiny-toolrow-path' }, 'job ' + parts.job) : null
      )
    }

    return h('div', { className: 'tiiny-toolrow' },
      h('div', { className: 'tiiny-toolrow-head' },
        title,
        parts.model ? h(Pill, { state: 'unlocked' }, parts.model) : null
      ),
      prompt ? h('div', { className: 'tiiny-toolrow-note' }, prompt) : null,
      path ? h('div', { className: 'tiiny-toolrow-path' }, path) : null,
      h('div', { className: 'tiiny-toolrow-note' }, path
        ? 'Open it in the preview pane, or find it in the workspace.'
        : 'Finished; the saved path is in the details above.'),
      parts.notes.map(function (note, index) { return h('div', { className: 'tiiny-toolrow-note', key: 'note-' + index }, note) }),
      parts.extra.length > 0 ? h('div', { className: 'tiiny-toolrow-extra' }, parts.extra.join('\n')) : null
    )
  }

  // -------------------------------------------------------------------------
  // Speech: audio playback for generated voice/audio files
  // -------------------------------------------------------------------------

  var AUDIO_TYPES = { wav: 'audio/wav', mp3: 'audio/mpeg', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/opus', m4a: 'audio/mp4', aac: 'audio/mp4', webm: 'audio/webm' }

  function audioTypeOfPath(path) {
    var name = String(path || '').toLowerCase()
    var extension = name.slice(name.lastIndexOf('.') + 1)
    return AUDIO_TYPES[extension] || 'audio/wav'
  }

  /**
   * Load audio bytes for a workspace path. Generated speech lives under the
   * session working directory, so the workspace file service serves it; saved
   * voices live outside it and come from the plugin's own /files route.
   */
  function loadAudio(props, path, signal) {
    if (props.readBytes) {
      return props.readBytes(path, signal).then(function (data) {
        return data instanceof Uint8Array ? data : new Uint8Array(data || [])
      })
    }
    return fetch(API + '/files?path=' + encodeURIComponent(path), { cache: 'no-store', signal: signal }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status)
      return response.arrayBuffer().then(function (buffer) { return new Uint8Array(buffer) })
    })
  }

  function formatSeconds(value) {
    var total = Math.max(0, Number(value) || 0)
    var minutes = Math.floor(total / 60)
    var seconds = Math.floor(total % 60)
    return minutes + ':' + (seconds < 10 ? '0' : '') + seconds
  }

  /**
   * One shared audio element for every Tiiny speech row, so starting a second
   * clip stops the first instead of layering two voices.
   */
  var tiinyAudioBus = { element: null, listeners: [] }

  function tiinyAudio() {
    if (!tiinyAudioBus.element && typeof Audio !== 'undefined') {
      var element = new Audio()
      element.preload = 'metadata'
      tiinyAudioBus.element = element
    }
    return tiinyAudioBus.element
  }

  function notifyAudio(source) {
    tiinyAudioBus.listeners.slice().forEach(function (listener) { listener(source) })
  }

  /** Audio player for one saved clip: play/pause, native controls, speed, download. */
  function TiinyAudioPlayer(props) {
    var path = props.path
    var _url = useState(null), url = _url[0], setUrl = _url[1]
    var _error = useState(null), error = _error[0], setError = _error[1]
    var _auto = useState(null), autoLoad = _auto[0], setAutoLoad = _auto[1]
    var _mount = useState(function () { return { source: null } }), mount = _mount[0]
    var _playing = useState(false), playing = _playing[0], setPlaying = _playing[1]
    var _rate = useState(1), rate = _rate[0], setRate = _rate[1]
    var _duration = useState(null), duration = _duration[0], setDuration = _duration[1]

    useEffect(function () {
      if (!path) return undefined
      var controller = new AbortController()
      loadAudio(props, path, controller.signal).then(function (bytes) {
        if (controller.signal.aborted) return
        if (!bytes.byteLength) throw new Error('the file is empty')
        setUrl(URL.createObjectURL(new Blob([bytes], { type: audioTypeOfPath(path) })))
      }).catch(function (cause) {
        if (controller.signal.aborted) return
        if (props.openFile) setAutoLoad(function () { props.openFile(path) })
        setError(String(cause && cause.message ? cause.message : cause))
      })
      return function () { controller.abort() }
    }, [path])

    useEffect(function () {
      return function () { if (url) URL.revokeObjectURL(url) }
    }, [url])

    useEffect(function () {
      // Each player shows its own pause state: when another clip starts, this
      // row's icon goes back to play even though the shared element moved on.
      var listener = function (source) {
        if (source !== path) setPlaying(false)
      }
      tiinyAudioBus.listeners.push(listener)
      return function () {
        var index = tiinyAudioBus.listeners.indexOf(listener)
        if (index >= 0) tiinyAudioBus.listeners.splice(index, 1)
      }
    }, [path])

    function toggle() {
      // The native <audio> control plays the clip on its own; this button is
      // the cross-row control, so it only stops clips this row did not start.
      var element = tiinyAudio()
      if (!url || !element) return
      var mine = mount.source === path && !element.paused
      if (mine) {
        element.pause()
        setPlaying(false)
        return
      }
      element.src = url
      mount.source = path
      element.playbackRate = rate
      var started = element.play()
      if (started && started.catch) started.catch(function (cause) { setError(String(cause && cause.message ? cause.message : cause)) })
      tiinyAudioBus.listeners.slice().forEach(function (listener) { listener(path) })
      setPlaying(true)
    }

    function changeRate(event) {
      var next = Number(event.target.value) || 1
      setRate(next)
      var element = tiinyAudio()
      if (element) element.playbackRate = next
      if (props.onRateChange) props.onRateChange(next, path)
    }

    if (error) {
      return h('div', { className: 'tiiny-audio-missing' },
        h('span', null, 'Inline player unavailable (' + error + ').'),
        autoLoad ? h('button', { type: 'button', className: 'tiiny-btn small', onClick: autoLoad }, 'Open in preview') : null,
        h('div', { className: 'tiiny-toolrow-path' }, path))
    }
    if (!url) {
      return h('div', { className: 'tiiny-audio-loading' }, h('span', { className: 'tiiny-spin' }), 'Loading audio…')
    }
    return h('div', { className: 'tiiny-audio' },
      h('audio', {
        className: 'tiiny-audio-player',
        src: url,
        controls: true,
        preload: 'metadata',
        onPlay: function () { notifyAudio(path); setPlaying(true) },
        onPause: function () { setPlaying(false) },
        onEnded: function () { setPlaying(false) },
        onLoadedMetadata: function (event) {
          var value = event.target && event.target.duration
          if (Number.isFinite(value)) setDuration(value)
        }
      }),
      h('div', { className: 'tiiny-audio-meta' },
        h('span', null, String(path.split('/').pop() || '').split('.').pop().toUpperCase()),
        duration !== null ? h('span', null, formatSeconds(duration)) : null,
        h('button', {
          type: 'button',
          className: 'tiiny-audio-btn',
          style: { width: '32px', height: '24px', fontSize: '12px' },
          'aria-pressed': playing ? 'true' : 'false',
          title: 'Play through the shared Tiiny player',
          onClick: toggle
        }, playing ? '❚❚' : '▶'),
        h('label', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
          'Speed',
          h('input', { type: 'range', min: 0.5, max: 2, step: 0.05, value: rate, onChange: changeRate }),
          h('span', null, rate.toFixed(2) + '×')),
        h('a', { className: 'tiiny-audio-download', href: url, download: String(path).split('/').pop(), style: { color: 'var(--dsw-alias-state-business-primary)', textDecoration: 'none' } }, 'Download'))
    )
  }

  /** Tool row for tiiny_speech / tiiny_speech_design: player, transcript, voice description. */
  function TiinySpeechToolView(props) {
    var block = props.block || {}
    var call = block.call || {}
    var args = call.args || block.args || {}
    var isDesign = props.toolName === 'tiiny_speech_design'
    var title = isDesign ? 'Designed voice' : 'Voice'

    if (props.phase !== 'result') {
      return h('div', { className: 'tiiny-toolrow', role: 'status' },
        h('div', { className: 'tiiny-toolrow-head' }, h('span', { className: 'tiiny-spin' }), title + ' on Tiiny Pocket…'),
        typeof args.text === 'string' ? h('div', { className: 'tiiny-toolrow-note' }, args.text) : null)
    }

    var texts = (block.content || []).filter(function (part) { return part && part.type === 'text' && typeof part.text === 'string' })
      .map(function (part) { return part.text })
    var joined = texts.join('\n')
    if (block.isError) {
      return h('div', { className: 'tiiny-toolrow' },
        h('div', { className: 'tiiny-toolrow-head' }, title + ' failed'),
        h('div', { className: 'tiiny-error', style: { marginTop: '8px' } }, joined || 'The device could not produce audio.'))
    }
    function tag(name) {
      var match = new RegExp('<' + name + '>([\\s\\S]*?)</' + name + '>').exec(joined)
      return match ? match[1] : null
    }
    if (/<status>running<\/status>/.test(joined)) {
      return h('div', { className: 'tiiny-toolrow' },
        h('div', { className: 'tiiny-toolrow-head' }, h('span', { className: 'tiiny-spin' }), 'Speech job running in the background'),
        typeof args.text === 'string' ? h('div', { className: 'tiiny-toolrow-note' }, args.text) : null,
        h('div', { className: 'tiiny-toolrow-note' }, 'Progress is in the Waiting on Tiiny card above the composer.'))
    }
    var notes = []
    var re = /<note>([\s\S]*?)<\/note>/g
    var note
    while ((note = re.exec(joined)) !== null) notes.push(note[1])
    var path = tag('path') || (block.meta && typeof block.meta.path === 'string' ? block.meta.path : null)
    var mode = tag('voice-mode')
    var voice = tag('voice') || (typeof args.name === 'string' ? args.name : null)
    var description = isDesign && typeof args.describe === 'string' ? args.describe : (voice ? 'Saved voice — reuse it by name in later calls.' : null)
    return h('div', { className: 'tiiny-toolrow' },
      h('div', { className: 'tiiny-toolrow-head' },
        title + (mode ? ' · ' + mode : ''),
        tag('model') ? h(Pill, { state: 'unlocked' }, tag('model')) : null,
        voice ? h(Pill, { state: 'unlocked' }, 'voice: ' + voice) : null),
      typeof args.text === 'string'
        ? h('div', { className: 'tiiny-toolrow-note', style: { fontStyle: 'italic', color: 'var(--dsw-alias-label-secondary)', fontSize: '12px' } }, '“' + args.text + '”')
        : null,
      description ? h('div', { className: 'tiiny-toolrow-note' }, description) : null,
      path && props.readBytes ? h(TiinyAudioPlayer, { path: path, readBytes: props.readBytes, openFile: props.openFile }) : null,
      path ? h('div', { className: 'tiiny-toolrow-path' }, path) : null,
      notes.map(function (text, index) { return h('div', { className: 'tiiny-toolrow-note', key: 'note-' + index }, text) })
    )
  }

  /**
   * Always-visible image gallery for a completed turn. Tool rows live inside
   * the collapsible work-details group, so their images hide when the turn
   * folds; this turn-tail entry renders outside that group, under the answer.
   */
  function TiinyTurnTail(props) {
    var turn = props.turn
    var loadImage = props.loadImage
    var snapshot = props.useSession ? props.useSession(function (state) { return state }) : null
    var results = []
    if (snapshot && turn && snapshot.locations && typeof snapshot.locations.getTurn === 'function' && snapshot.nodes) {
      var keys = snapshot.locations.getTurn(turn.turn) || []
      for (var i = 0; i < keys.length; i++) {
        var node = snapshot.nodes.get(keys[i])
        if (!node || node.kind !== 'tool-result' || node.isError) continue
        var is3d = node.name === 'tiiny_image_to_3d'
        if (!is3d && node.name !== 'tiiny_image_generate' && node.name !== 'tiiny_image_edit') continue
        var images = (node.content || []).filter(function (part) { return part && part.type === 'image' && part.attachment })
        var texts = (node.content || []).filter(function (part) { return part && part.type === 'text' && typeof part.text === 'string' })
          .map(function (part) { return part.text })
        var meta = node.meta && typeof node.meta.path === 'string' ? node.meta.path : null
        var meshPath = is3d ? (envelopeParts(texts).path || meta) : null
        if (images.length > 0 || meshPath) results.push({ node: node, images: images, meshPath: meshPath })
      }
    }
    if (results.length === 0) return null

    return h('div', { className: 'tiiny-tail' }, results.map(function (result) {
      var texts = (result.node.content || []).filter(function (part) { return part && part.type === 'text' && typeof part.text === 'string' })
        .map(function (part) { return part.text })
      var parts = envelopeParts(texts)
      var isEdit = result.node.name === 'tiiny_image_edit'
      var is3d = result.node.name === 'tiiny_image_to_3d'
      return h('div', { className: 'tiiny-toolrow', key: result.node.callId },
        h('div', { className: 'tiiny-toolrow-head' },
          is3d ? '3D model' : isEdit ? 'Edited image' : 'Generated image',
          parts.model ? h(Pill, { state: 'unlocked' }, parts.model) : null
        ),
        result.meshPath ? h(TiinyGlbViewer, { path: result.meshPath, readBytes: props.readBytes }) : null,
        h('div', { className: 'tiiny-tail-images' }, result.images.map(function (part, index) {
          return h(TiinyToolImage, {
            key: part.attachment.attachmentId || index,
            attachment: part.attachment,
            loadImage: loadImage,
            compact: true
          })
        })),
        parts.path ? h('div', { className: 'tiiny-toolrow-path' }, parts.path) : null,
        parts.notes.map(function (note, index) {
          return h('div', { className: 'tiiny-toolrow-note', key: 'note-' + index }, note)
        })
      )
    }))
  }

  // -------------------------------------------------------------------------
  // Interactive GLB preview (no external renderer): parse glTF-binary, draw
  // with WebGL2, orbit with the pointer, auto-rotate, zoom with the wheel.
  // -------------------------------------------------------------------------

  function m4() { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) }

  function m4mul(a, b) {
    var out = new Float32Array(16)
    for (var c = 0; c < 4; c++) {
      for (var r = 0; r < 4; r++) {
        out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
      }
    }
    return out
  }

  function m4translate(x, y, z) { var m = m4(); m[12] = x; m[13] = y; m[14] = z; return m }

  function m4rotY(a) { var m = m4(); var c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m }

  function m4rotX(a) { var m = m4(); var c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m }

  function m4perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2)
    var m = new Float32Array(16)
    m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = (2 * far * near) / (near - far)
    return m
  }

  function m4fromArray(a) { return new Float32Array(a) }

  function composeTrs(node) {
    if (Array.isArray(node.matrix) && node.matrix.length === 16) return m4fromArray(node.matrix)
    var t = node.translation || [0, 0, 0]
    var q = node.rotation || [0, 0, 0, 1]
    var s = node.scale || [1, 1, 1]
    var x = q[0], y = q[1], z = q[2], w = q[3]
    var m = m4()
    m[0] = (1 - 2 * (y * y + z * z)) * s[0]
    m[1] = 2 * (x * y + z * w) * s[0]
    m[2] = 2 * (x * z - y * w) * s[0]
    m[4] = 2 * (x * y - z * w) * s[1]
    m[5] = (1 - 2 * (x * x + z * z)) * s[1]
    m[6] = 2 * (y * z + x * w) * s[1]
    m[8] = 2 * (x * z + y * w) * s[2]
    m[9] = 2 * (y * z - x * w) * s[2]
    m[10] = (1 - 2 * (x * x + y * y)) * s[2]
    m[12] = t[0]; m[13] = t[1]; m[14] = t[2]
    return m
  }

  function transformPoint(m, x, y, z) {
    return [
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14],
    ]
  }

  /** Parse a .glb container into its JSON document and binary chunk. */
  function parseGlb(buffer) {
    var dv = new DataView(buffer)
    if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB file')
    var total = dv.getUint32(8, true)
    var offset = 12
    var json = null
    var bin = null
    while (offset + 8 <= Math.min(total, buffer.byteLength)) {
      var chunkLength = dv.getUint32(offset, true)
      var chunkType = dv.getUint32(offset + 4, true)
      var start = offset + 8
      if (chunkType === 0x4e4f534a) {
        json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, start, chunkLength)))
      } else if (chunkType === 0x004e4942) {
        bin = new Uint8Array(buffer, start, chunkLength)
      }
      offset = start + chunkLength
    }
    if (!json) throw new Error('GLB has no JSON chunk')
    return { json: json, bin: bin }
  }

  var COMPONENT = {
    5120: { size: 1, array: Int8Array },
    5121: { size: 1, array: Uint8Array },
    5122: { size: 2, array: Int16Array },
    5123: { size: 2, array: Uint16Array },
    5125: { size: 4, array: Uint32Array },
    5126: { size: 4, array: Float32Array },
  }
  var TYPE_COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }

  function readAccessor(json, bin, index) {
    var accessor = json.accessors[index]
    var spec = COMPONENT[accessor.componentType]
    if (!spec) throw new Error('unsupported component type ' + accessor.componentType)
    var components = TYPE_COMPONENTS[accessor.type] || 1
    var count = accessor.count
    var out = new spec.array(count * components)
    if (accessor.bufferView === undefined) return out
    var view = json.bufferViews[accessor.bufferView]
    var base = (view.byteOffset || 0) + (accessor.byteOffset || 0)
    var elementBytes = spec.size * components
    var stride = view.byteStride || elementBytes
    if (stride === elementBytes && (base % spec.size) === 0) {
      var direct = new spec.array(bin.buffer, bin.byteOffset + base, count * components)
      out.set(direct)
      return out
    }
    var dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength)
    for (var i = 0; i < count; i++) {
      var at = base + i * stride
      for (var c = 0; c < components; c++) {
        var p = at + c * spec.size
        var v
        switch (accessor.componentType) {
          case 5126: v = dv.getFloat32(p, true); break
          case 5125: v = dv.getUint32(p, true); break
          case 5123: v = dv.getUint16(p, true); break
          case 5122: v = dv.getInt16(p, true); break
          case 5121: v = dv.getUint8(p); break
          default: v = dv.getInt8(p); break
        }
        out[i * components + c] = v
      }
    }
    return out
  }

  /** Flatten every scene primitive into world-space drawable geometry. */
  function extractGlbGeometry(json, bin) {
    var meshes = []
    var bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
    var sceneIndex = json.scene ?? 0
    var scenes = json.scenes || [{ nodes: json.nodes ? json.nodes.map(function (_, i) { return i }) : [] }]
    var scene = scenes[sceneIndex] || scenes[0] || { nodes: [] }

    function walk(nodeIndex, parentMatrix) {
      var node = json.nodes[nodeIndex]
      if (!node) return
      var matrix = m4mul(parentMatrix, composeTrs(node))
      if (node.mesh !== undefined) {
        var mesh = json.meshes[node.mesh]
        for (var p = 0; p < mesh.primitives.length; p++) {
          var prim = mesh.primitives[p]
          if (prim.mode !== undefined && prim.mode !== 4) continue
          var posAccessor = prim.attributes.POSITION
          if (posAccessor === undefined) continue
          var rawPositions = readAccessor(json, bin, posAccessor)
          var positions = new Float32Array(rawPositions.length)
          for (var i = 0; i < rawPositions.length; i += 3) {
            var world = transformPoint(matrix, rawPositions[i], rawPositions[i + 1], rawPositions[i + 2])
            positions[i] = world[0]; positions[i + 1] = world[1]; positions[i + 2] = world[2]
            if (world[0] < bounds.min[0]) bounds.min[0] = world[0]
            if (world[1] < bounds.min[1]) bounds.min[1] = world[1]
            if (world[2] < bounds.min[2]) bounds.min[2] = world[2]
            if (world[0] > bounds.max[0]) bounds.max[0] = world[0]
            if (world[1] > bounds.max[1]) bounds.max[1] = world[1]
            if (world[2] > bounds.max[2]) bounds.max[2] = world[2]
          }
          var uvs = prim.attributes.TEXCOORD_0 === undefined ? null : readAccessor(json, bin, prim.attributes.TEXCOORD_0)
          var indices = prim.indices === undefined
            ? new Uint32Array(positions.length / 3).map(function (_, i) { return i })
            : readAccessor(json, bin, prim.indices)
          var material = prim.material === undefined ? null : json.materials[prim.material]
          meshes.push({ positions: positions, uvs: uvs, indices: indices, material: material })
        }
      }
      var children = node.children || []
      for (var c = 0; c < children.length; c++) walk(children[c], matrix)
    }

    for (var n = 0; n < scene.nodes.length; n++) walk(scene.nodes[n], m4())
    if (!isFinite(bounds.min[0])) { bounds.min = [-1, -1, -1]; bounds.max = [1, 1, 1] }
    return { meshes: meshes, bounds: bounds }
  }

  function glbTextureSource(json, index) {
    var texture = json.textures && json.textures[index]
    if (!texture) return null
    var image = json.images && json.images[texture.source]
    if (!image || image.bufferView === undefined) return null
    var view = json.bufferViews[image.bufferView]
    return {
      mimeType: image.mimeType || 'image/png',
      bytes: new Uint8Array(json.__bin.buffer, json.__bin.byteOffset + (view.byteOffset || 0), view.byteLength),
    }
  }

  var GLB_VERTEX = [
    '#version 300 es',
    'in vec3 aPos; in vec2 aUv;',
    'uniform mat4 uMvp;',
    'out vec3 vWorld; out vec2 vUv;',
    'void main(){ vWorld = aPos; vUv = aUv; gl_Position = uMvp * vec4(aPos, 1.0); }',
  ].join('\n')

  var GLB_FRAGMENT = [
    '#version 300 es',
    'precision highp float;',
    'in vec3 vWorld; in vec2 vUv; out vec4 outColor;',
    'uniform sampler2D uTex; uniform bool uHasTex; uniform bool uHasUv; uniform vec3 uBase; uniform vec3 uEye;',
    'void main(){',
    '  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));',
    '  if (!gl_FrontFacing) n = -n;',
    '  vec3 l1 = normalize(vec3(0.45, 0.85, 0.55));',
    '  vec3 l2 = normalize(vec3(-0.6, 0.25, -0.75));',
    '  float d = max(dot(n, l1), 0.0) * 0.78 + max(dot(n, l2), 0.0) * 0.22 + 0.22;',
    '  vec3 base = uBase;',
    '  if (uHasTex && uHasUv) base *= texture(uTex, vUv).rgb;',
    '  vec3 v = normalize(uEye - vWorld);',
    '  vec3 h = normalize(l1 + v);',
    '  float spec = pow(max(dot(n, h), 0.0), 28.0) * 0.22;',
    '  outColor = vec4(base * d + spec, 1.0);',
    '}',
  ].join('\n')

  function createGlbViewer(canvas, buffer) {
    var parsed = parseGlb(buffer)
    parsed.json.__bin = parsed.bin
    var geometry = extractGlbGeometry(parsed.json, parsed.bin)
    var gl = canvas.getContext('webgl2', { antialias: true, alpha: true, preserveDrawingBuffer: false })
    if (!gl) throw new Error('WebGL2 is not available in this browser')

    function compile(type, source) {
      var shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error('shader: ' + gl.getShaderInfoLog(shader))
      }
      return shader
    }
    var program = gl.createProgram()
    gl.attachShader(program, compile(gl.VERTEX_SHADER, GLB_VERTEX))
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, GLB_FRAGMENT))
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(program))
    gl.useProgram(program)
    var loc = {
      pos: gl.getAttribLocation(program, 'aPos'),
      uv: gl.getAttribLocation(program, 'aUv'),
      mvp: gl.getUniformLocation(program, 'uMvp'),
      tex: gl.getUniformLocation(program, 'uTex'),
      hasTex: gl.getUniformLocation(program, 'uHasTex'),
      hasUv: gl.getUniformLocation(program, 'uHasUv'),
      base: gl.getUniformLocation(program, 'uBase'),
      eye: gl.getUniformLocation(program, 'uEye'),
    }

    var bounds = geometry.bounds
    var center = [
      (bounds.min[0] + bounds.max[0]) / 2,
      (bounds.min[1] + bounds.max[1]) / 2,
      (bounds.min[2] + bounds.max[2]) / 2,
    ]
    var radius = Math.max(
      bounds.max[0] - bounds.min[0],
      bounds.max[1] - bounds.min[1],
      bounds.max[2] - bounds.min[2],
    ) / 2 || 1

    var draws = geometry.meshes.map(function (mesh) {
      var vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      var posBuffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer)
      gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW)
      gl.enableVertexAttribArray(loc.pos)
      gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0)
      if (mesh.uvs && loc.uv >= 0) {
        var uvBuffer = gl.createBuffer()
        gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer)
        gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.STATIC_DRAW)
        gl.enableVertexAttribArray(loc.uv)
        gl.vertexAttribPointer(loc.uv, 2, gl.FLOAT, false, 0, 0)
      }
      var indexBuffer = gl.createBuffer()
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW)
      gl.bindVertexArray(null)
      var pbr = (mesh.material && mesh.material.pbrMetallicRoughness) || {}
      var color = pbr.baseColorFactor || [1, 1, 1, 1]
      var texture = null
      if (pbr.baseColorTexture && pbr.baseColorTexture.index !== undefined) {
        var source = glbTextureSource(parsed.json, pbr.baseColorTexture.index)
        if (source) {
          var tex = gl.createTexture()
          gl.bindTexture(gl.TEXTURE_2D, tex)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([230, 230, 230, 255]))
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
          texture = { handle: tex, ready: false }
          var blob = new Blob([source.bytes], { type: source.mimeType })
          createImageBitmap(blob).then(function (bitmap) {
            gl.bindTexture(gl.TEXTURE_2D, tex)
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
            gl.generateMipmap(gl.TEXTURE_2D)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
            texture.ready = true
            if (typeof bitmap.close === 'function') bitmap.close()
          }).catch(function () {})
        }
      }
      return {
        vao: vao,
        count: mesh.indices.length,
        indexType: mesh.indices instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT,
        hasUv: !!mesh.uvs,
        color: color,
        texture: texture,
      }
    })

    var yaw = 0.6, pitch = 0.18, zoom = 1
    var dragging = false, lastX = 0, lastY = 0, autoRotate = true
    var frame = 0, disposed = false

    function resize() {
      var dpr = Math.min(2, window.devicePixelRatio || 1)
      var width = Math.max(1, Math.round(canvas.clientWidth * dpr))
      var height = Math.max(1, Math.round(canvas.clientHeight * dpr))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
    }

    function render() {
      if (disposed) return
      resize()
      var dpr = Math.min(2, window.devicePixelRatio || 1)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.enable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)

      if (autoRotate && !dragging) yaw += 0.0045
      var model = m4mul(m4rotY(yaw), m4mul(m4rotX(pitch), m4translate(-center[0], -center[1], -center[2])))
      var distance = radius * 3.0 * zoom
      var proj = m4perspective(0.75, canvas.width / Math.max(1, canvas.height), radius * 0.01, radius * 40)
      var view = m4translate(0, 0, -distance)
      var mvp = m4mul(proj, m4mul(view, model))

      gl.useProgram(program)
      gl.uniformMatrix4fv(loc.mvp, false, mvp)
      gl.uniform3f(loc.eye, 0, 0, distance)
      gl.activeTexture(gl.TEXTURE0)
      gl.uniform1i(loc.tex, 0)

      for (var i = 0; i < draws.length; i++) {
        var draw = draws[i]
        gl.uniform1i(loc.hasUv, draw.hasUv ? 1 : 0)
        gl.uniform1i(loc.hasTex, draw.texture && draw.texture.ready ? 1 : 0)
        gl.uniform3f(loc.base, draw.color[0], draw.color[1], draw.color[2])
        if (draw.texture) gl.bindTexture(gl.TEXTURE_2D, draw.texture.handle)
        gl.bindVertexArray(draw.vao)
        gl.drawElements(gl.TRIANGLES, draw.count, draw.indexType, 0)
      }
      gl.bindVertexArray(null)
      frame = requestAnimationFrame(render)
    }

    function onPointerDown(event) {
      dragging = true
      lastX = event.clientX
      lastY = event.clientY
      if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId)
    }
    function onPointerMove(event) {
      if (!dragging) return
      yaw += (event.clientX - lastX) * 0.01
      pitch = Math.max(-1.3, Math.min(1.3, pitch + (event.clientY - lastY) * 0.01))
      lastX = event.clientX
      lastY = event.clientY
    }
    function onPointerUp() { dragging = false }
    function onWheel(event) {
      event.preventDefault()
      zoom = Math.max(0.45, Math.min(2.6, zoom * (event.deltaY > 0 ? 1.1 : 0.9)))
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerUp)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    frame = requestAnimationFrame(render)

    return {
      triangles: draws.reduce(function (sum, d) { return sum + d.count / 3 }, 0),
      dispose: function () {
        disposed = true
        cancelAnimationFrame(frame)
        canvas.removeEventListener('pointerdown', onPointerDown)
        canvas.removeEventListener('pointermove', onPointerMove)
        canvas.removeEventListener('pointerup', onPointerUp)
        canvas.removeEventListener('pointercancel', onPointerUp)
        canvas.removeEventListener('wheel', onWheel)
        draws.forEach(function (d) { gl.deleteVertexArray(d.vao) })
        gl.getExtension('WEBGL_lose_context')?.loseContext()
      },
    }
  }

  /** One interactive GLB card: load bytes from the session workspace, then view. */
  function TiinyGlbViewer(props) {
    var path = props.path
    var readBytes = props.readBytes
    var _state = useState({ phase: 'loading', error: null, triangles: 0, bytes: 0 }), state = _state[0], setState = _state[1]
    var canvasRef = React.useRef(null)
    var viewerRef = React.useRef(null)

    useEffect(function () {
      var alive = true
      var controller = new AbortController()
      setState({ phase: 'loading', error: null, triangles: 0, bytes: 0 })
      readBytes(path, controller.signal)
        .then(function (result) {
          if (!alive) return
          var value = result && result.ok === true ? result.value : result
          if (result && result.ok === false) {
            throw new Error((result.error && (result.error.message || result.error.code)) || 'could not read the file')
          }
          if (!value) throw new Error('empty file read result')
          var data = value.data !== undefined ? value.data : value
          var bytes
          if (data instanceof Uint8Array) bytes = data
          else if (Array.isArray(data)) bytes = new Uint8Array(data)
          else if (typeof data === 'string') {
            var binary = atob(data)
            bytes = new Uint8Array(binary.length)
            for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
          } else throw new Error('unexpected file payload')
          var buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
          setState({ phase: 'parsing', error: null, triangles: 0, bytes: buffer.byteLength })
          // Yield once so the parsing state paints before the big parse.
          return new Promise(function (resolve) { setTimeout(resolve, 20) }).then(function () {
            if (!alive) return
            var viewer = createGlbViewer(canvasRef.current, buffer)
            viewerRef.current = viewer
            setState({ phase: 'ready', error: null, triangles: viewer.triangles, bytes: buffer.byteLength })
          })
        })
        .catch(function (error) {
          if (alive) setState({ phase: 'error', error: String(error && error.message ? error.message : error), triangles: 0, bytes: 0 })
        })
      return function () {
        alive = false
        controller.abort()
        if (viewerRef.current) { viewerRef.current.dispose(); viewerRef.current = null }
      }
    }, [path])

    return h('div', { className: 'tiiny-glb' },
      h('div', { className: 'tiiny-glb-frame' },
        h('canvas', { ref: canvasRef, className: 'tiiny-glb-canvas', 'aria-label': '3D model preview' }),
        state.phase !== 'ready'
        ? h('div', { className: 'tiiny-glb-overlay' },
          state.phase === 'error'
            ? h('div', { className: 'tiiny-glb-error' }, 'Preview unavailable: ' + state.error)
            : h('div', { className: 'tiiny-glb-loading' },
              h('span', { className: 'tiiny-spin' }),
              state.phase === 'parsing' ? 'Building mesh…' : 'Loading 3D model…'))
        : null
      ),
      state.phase === 'ready'
        ? h('div', { className: 'tiiny-glb-hint' },
          Math.round(state.triangles).toLocaleString() + ' triangles · drag to orbit · scroll to zoom')
        : null,
      h('div', { className: 'tiiny-glb-path' }, path)
    )
  }

  /**
   * Right-Sidebar document preview for .glb files: the same viewer, fed by the
   * document preview owner's complete-bytes content.
   */
  var VIDEO_PREVIEW_ID = 'dsh-tiiny/video-preview'
  var VIDEO_TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', ogv: 'video/ogg' }

  function videoTypeOfPath(path) {
    var name = String(path || '').toLowerCase()
    var extension = name.slice(name.lastIndexOf('.') + 1)
    return VIDEO_TYPES[extension] || 'video/mp4'
  }

  function formatClock(seconds) {
    var total = Math.max(0, Math.round(Number(seconds) || 0))
    var minutes = Math.floor(total / 60)
    var rest = total % 60
    return minutes + ':' + (rest < 10 ? '0' : '') + rest
  }

  /**
   * Right-Sidebar document preview for video files: complete bytes become a
   * Blob URL played in a native <video> element with transport controls.
   */
  var AUDIO_PREVIEW_ID = 'dsh-tiiny/audio-preview'
  var AUDIO_TYPES = { wav: 'audio/wav', mp3: 'audio/mpeg', flac: 'audio/flac', ogg: 'audio/ogg', oga: 'audio/ogg', m4a: 'audio/mp4' }

  function audioTypeOfPath(path) {
    var name = String(path || '').toLowerCase()
    return AUDIO_TYPES[name.slice(name.lastIndexOf('.') + 1)] || 'audio/wav'
  }

  /**
   * Play a saved audio file in the document pane.
   *
   * Speech, music and transcripts are files on disk, so without this a finished
   * song is only a path in a tool result. The blob URL is revoked on unmount;
   * duration comes from the element once metadata loads.
   */
  function TiinyAudioDocumentBody(props) {
    var content = props.content || {}
    var data = content.kind === 'bytes' ? content.data : null
    var path = String(props.resourceAddress || '')
    var _url = useState(null), url = _url[0], setUrl = _url[1]
    var _error = useState(null), error = _error[0], setError = _error[1]
    var _duration = useState(null), duration = _duration[0], setDuration = _duration[1]

    useEffect(function () {
      if (!data || !data.byteLength) return undefined
      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        setError('This browser cannot play local audio blobs')
        return undefined
      }
      var objectUrl = null
      try {
        objectUrl = URL.createObjectURL(new Blob([data], { type: audioTypeOfPath(path) }))
        setUrl(objectUrl)
        setError(null)
      } catch (cause) {
        setError(String(cause && cause.message ? cause.message : cause))
      }
      return function () {
        if (objectUrl) URL.revokeObjectURL(objectUrl)
        setUrl(null)
      }
    }, [data, path])

    function formatSeconds(value) {
      if (!isFinite(value) || value <= 0) return null
      var minutes = Math.floor(value / 60)
      var seconds = Math.round(value % 60)
      return minutes + ':' + String(seconds).padStart(2, '0')
    }

    var size = data && data.byteLength ? String(Math.round(data.byteLength / 1024)) + ' KB' : null
    var length = formatSeconds(duration)

    return h('div', { className: 'tiiny-audio tiiny-audio-pane' },
      error ? h('div', { className: 'tiiny-glb-error' }, error) : null,
      url === null && !error ? h('div', { className: 'tiiny-glb-loading' }, 'Loading audio…') : null,
      url !== null ? h('audio', {
        className: 'tiiny-audio-player',
        controls: true,
        src: url,
        onLoadedMetadata: function (event) {
          var node = event && event.currentTarget
          if (node && isFinite(node.duration)) setDuration(node.duration)
        },
      }) : null,
      h('div', { className: 'tiiny-glb-hint' }, [length, size, path ? path.split('/').pop() : null].filter(Boolean).join(' · '))
    )
  }

  var TEXT_PREVIEW_ID = 'dsh-tiiny/text-preview'

  /** Show a saved .json or .txt inline: embedding vectors, a transcript. */
  function TiinyTextDocumentBody(props) {
    var content = props.content || {}
    var data = content.kind === 'bytes' ? content.data : null
    var path = String(props.resourceAddress || '')
    var text = ''
    if (data && data.byteLength) {
      try {
        var bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
        text = new TextDecoder().decode(bytes.subarray(0, 200000))
      } catch (cause) {
        text = ''
      }
    }
    var truncated = data && data.byteLength > 200000
    return h('div', { className: 'tiiny-text-pane' },
      h('pre', { className: 'tiiny-text-body' }, text || '(empty file)'),
      h('div', { className: 'tiiny-glb-hint' }, [
        truncated ? 'truncated to the first 200 KB' : null,
        data && data.byteLength ? String(Math.round(data.byteLength / 1024)) + ' KB' : null,
        path ? path.split('/').pop() : null,
      ].filter(Boolean).join(' · '))
    )
  }

  var IMAGE_PREVIEW_ID = 'dsh-tiiny/image-preview'
  var IMAGE_TYPES = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' }

  function imageTypeOfPath(path) {
    var name = String(path || '').toLowerCase()
    return IMAGE_TYPES[name.slice(name.lastIndexOf('.') + 1)] || 'image/png'
  }

  /** Show an image at natural size, scaled to the pane: a render, a vectorization, a CAD view. */
  function TiinyImageDocumentBody(props) {
    var content = props.content || {}
    var data = content.kind === 'bytes' ? content.data : null
    var path = String(props.resourceAddress || '')
    var _url = useState(null), url = _url[0], setUrl = _url[1]
    var _error = useState(null), error = _error[0], setError = _error[1]

    useEffect(function () {
      if (!data || !data.byteLength) return undefined
      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        setError('This browser cannot render local image blobs')
        return undefined
      }
      var objectUrl = null
      try {
        objectUrl = URL.createObjectURL(new Blob([data], { type: imageTypeOfPath(path) }))
        setUrl(objectUrl)
        setError(null)
      } catch (cause) {
        setError(String(cause && cause.message ? cause.message : cause))
      }
      return function () {
        if (objectUrl) URL.revokeObjectURL(objectUrl)
        setUrl(null)
      }
    }, [data, path])

    var size = data && data.byteLength ? String(Math.round(data.byteLength / 1024)) + ' KB' : null

    return h('div', { className: 'tiiny-svg-pane' },
      error ? h('div', { className: 'tiiny-glb-error' }, error) : null,
      url !== null ? h('img', { className: 'tiiny-svg-image', src: url, alt: path ? path.split('/').pop() : 'image' }) : null,
      h('div', { className: 'tiiny-glb-hint' }, [size, path ? path.split('/').pop() : null].filter(Boolean).join(' · '))
    )
  }

  function TiinyVideoDocumentBody(props) {
    var content = props.content || {}
    var data = content.kind === 'bytes' ? content.data : null
    var path = String(props.resourceAddress || '')
    var _url = useState(null), url = _url[0], setUrl = _url[1]
    var _error = useState(null), error = _error[0], setError = _error[1]
    var _duration = useState(null), duration = _duration[0], setDuration = _duration[1]
    var _slow = useState(false), slow = _slow[0], setSlow = _slow[1]

    useEffect(function () {
      if (!url || duration !== null) { setSlow(false); return undefined }
      var timer = setTimeout(function () { setSlow(true) }, 4000)
      return function () { clearTimeout(timer) }
    }, [url, duration])

    useEffect(function () {
      if (!data || !data.byteLength) return undefined
      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        setError('This browser cannot play local video blobs')
        return undefined
      }
      var objectUrl = null
      try {
        objectUrl = URL.createObjectURL(new Blob([data], { type: videoTypeOfPath(path) }))
        setUrl(objectUrl)
        setError(null)
      } catch (cause) {
        setError(String(cause && cause.message ? cause.message : cause))
      }
      return function () {
        if (objectUrl) URL.revokeObjectURL(objectUrl)
        setUrl(null)
      }
    }, [data, path])

    var size = data ? (data.byteLength >= 1024 * 1024 ? (data.byteLength / 1024 / 1024).toFixed(1) + ' MiB' : Math.round(data.byteLength / 1024) + ' KiB') : ''

    return h('div', { className: 'tiiny-video' },
      url
        ? h('video', {
          className: 'tiiny-video-player',
          src: url,
          controls: true,
          playsInline: true,
          preload: 'metadata',
          onLoadedMetadata: function (event) {
            var value = event.target && event.target.duration
            if (Number.isFinite(value)) setDuration(value)
          },
          onError: function () { setError('This file could not be decoded by the browser') }
        })
        : h('div', { className: 'tiiny-video-empty' },
          error
            ? h('div', { className: 'tiiny-glb-error' }, 'Preview unavailable: ' + error)
            : h('div', { className: 'tiiny-glb-loading' }, h('span', { className: 'tiiny-spin' }), 'Loading video…')),
      slow
        ? h('div', { className: 'tiiny-toolrow-note' },
          'Still loading metadata — if the picture stays black, the browser cannot decode this codec (H.265/HEVC and ProRes are common culprits). H.264 MP4 and VP8/VP9 WebM play in browsers.')
        : null,
      h('div', { className: 'tiiny-glb-hint' },
        [size, duration !== null ? formatClock(duration) : null, path.split('/').pop()].filter(Boolean).join(' · '))
    )
  }

  var GLB_PREVIEW_ID = 'dsh-tiiny/glb-preview'

  function TiinyGlbDocumentBody(props) {
    var content = props.content || {}
    var data = content.kind === 'bytes' ? content.data : null
    var _state = useState({ phase: 'idle', error: null, triangles: 0, bytes: 0 }), state = _state[0], setState = _state[1]
    var canvasRef = React.useRef(null)
    var viewerRef = React.useRef(null)

    useEffect(function () {
      if (!data || !data.byteLength) { setState({ phase: 'idle', error: null, triangles: 0, bytes: 0 }); return undefined }
      var alive = true
      setState({ phase: 'parsing', error: null, triangles: 0, bytes: data.byteLength })
      var timer = setTimeout(function () {
        if (!alive) return
        try {
          var buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
          var viewer = createGlbViewer(canvasRef.current, buffer)
          viewerRef.current = viewer
          setState({ phase: 'ready', error: null, triangles: viewer.triangles, bytes: data.byteLength })
        } catch (error) {
          setState({ phase: 'error', error: String(error && error.message ? error.message : error), triangles: 0, bytes: data.byteLength })
        }
      }, 16)
      return function () {
        alive = false
        clearTimeout(timer)
        if (viewerRef.current) { viewerRef.current.dispose(); viewerRef.current = null }
      }
    }, [data, data && data.byteLength])

    return h('div', { className: 'tiiny-glb tiiny-glb-pane' },
      h('div', { className: 'tiiny-glb-frame' },
        h('canvas', { ref: canvasRef, className: 'tiiny-glb-canvas tiiny-glb-canvas-pane', 'aria-label': '3D model preview' }),
        state.phase !== 'ready'
          ? h('div', { className: 'tiiny-glb-overlay' },
            state.phase === 'error'
              ? h('div', { className: 'tiiny-glb-error' }, 'Preview unavailable: ' + state.error)
              : h('div', { className: 'tiiny-glb-loading' },
                h('span', { className: 'tiiny-spin' }),
                state.phase === 'parsing' ? 'Building mesh…' : 'Loading 3D model…'))
          : null
      ),
      h('div', { className: 'tiiny-glb-hint' },
        state.phase === 'ready'
          ? Math.round(state.triangles).toLocaleString() + ' triangles · drag to orbit · scroll to zoom'
          : (state.bytes ? Math.round(state.bytes / 1024) + ' KiB' : ''))
    )
  }

  /** Compact row for media artifacts (video/GIF): path plus an Open preview action. */
  function TiinyMediaArtifactView(props) {
    var block = props.block || {}
    var texts = (block.content || []).filter(function (part) { return part && part.type === 'text' && typeof part.text === 'string' })
      .map(function (part) { return part.text })
    var joined = texts.join('\n')
    var path = (/<path>([\s\S]*?)<\/path>/.exec(joined) || [])[1] || (block.meta && block.meta.path) || null
    var content = (/<content>([\s\S]*?)<\/content>/.exec(joined) || [])[1] || ''
    var title = props.toolName === 'media_assemble' ? 'Video' : props.toolName === 'media_svg_animate' ? 'SVG animation' : 'Keyframe animation'

    if (props.phase !== 'result') {
      return h('div', { className: 'tiiny-toolrow', role: 'status' },
        h('div', { className: 'tiiny-toolrow-head' }, h('span', { className: 'tiiny-spin' }), title + ' on the host…'))
    }
    if (block.isError) {
      return h('div', { className: 'tiiny-toolrow' },
        h('div', { className: 'tiiny-toolrow-head' }, title + ' failed'),
        h('div', { className: 'tiiny-error', style: { marginTop: '8px' } }, joined || 'The operation failed.'))
    }
    return h('div', { className: 'tiiny-toolrow' },
      h('div', { className: 'tiiny-toolrow-head' },
        title,
        path
          ? h('button', { type: 'button', className: 'tiiny-btn small', style: { marginLeft: 'auto' }, onClick: function () { props.openFile(path) } }, 'Open preview')
          : null
      ),
      content ? h('div', { className: 'tiiny-toolrow-note' }, content) : null,
      path ? h('div', { className: 'tiiny-toolrow-path' }, path) : null
    )
  }

  /** Tool row for tiiny_image_to_3d: inline viewer once the GLB exists. */
  function Tiiny3dToolView(props) {
    var phase = props.phase
    var block = props.block || {}
    var call = block.call || {}
    var args = call.args || block.args || {}
    var prompt = typeof args.image_path === 'string' ? args.image_path : ''

    if (phase !== 'result') {
      return h('div', { className: 'tiiny-toolrow', role: 'status' },
        h('div', { className: 'tiiny-toolrow-head' }, h('span', { className: 'tiiny-spin' }), 'Building 3D model on Tiiny Pocket…'),
        prompt ? h('div', { className: 'tiiny-toolrow-note' }, prompt) : null
      )
    }

    var texts = (block.content || []).filter(function (part) { return part && part.type === 'text' && typeof part.text === 'string' })
      .map(function (part) { return part.text })
    var parts = envelopeParts(texts)
    var joined = texts.join('\n')
    var jobId = /<job>([^<]+)<\/job>/.exec(joined)
    if (block.isError) {
      return h('div', { className: 'tiiny-toolrow' },
        h('div', { className: 'tiiny-toolrow-head' }, '3D model failed'),
        h('div', { className: 'tiiny-error', style: { marginTop: '8px' } }, joined || 'The device could not build the model.')
      )
    }
    if (jobId || /<status>running<\/status>/.test(joined)) {
      return h('div', { className: 'tiiny-toolrow' },
        h('div', { className: 'tiiny-toolrow-head' }, h('span', { className: 'tiiny-spin' }), '3D job running in the background'),
        h('div', { className: 'tiiny-toolrow-note' }, 'Progress and ETA are in the Waiting on Tiiny card above the composer.')
      )
    }
    var path = parts.path || (block.meta && typeof block.meta.path === 'string' ? block.meta.path : null)
    if (!path) {
      return h('div', { className: 'tiiny-toolrow' }, h('div', { className: 'tiiny-toolrow-head' }, '3D model'), h('div', { className: 'tiiny-toolrow-note' }, joined))
    }
    return h('div', { className: 'tiiny-toolrow' },
      h('div', { className: 'tiiny-toolrow-head' },
        '3D model',
        parts.model ? h(Pill, { state: 'unlocked' }, parts.model) : null,
        props.openFile
          ? h('button', { type: 'button', className: 'tiiny-btn small', style: { marginLeft: 'auto' }, onClick: function () { props.openFile(path) } }, 'Open preview')
          : null
      ),
      h(TiinyGlbViewer, { path: path, readBytes: props.readBytes }),
      parts.notes.map(function (note, index) { return h('div', { className: 'tiiny-toolrow-note', key: 'n' + index }, note) })
    )
  }

  /**
   * Presentational half of the strip: given jobs, render the header, and the list
   * only when asked. Split from the polling container so a test can assert that
   * several finished jobs never force the list open — the bug where "Hide" did
   * nothing because `open || visible.length > 1` always won.
   */
  function TiinyLiveStrip(props) {
    var jobs = props.jobs || []
    var open = props.open === true
    var onToggle = props.onToggle || function () {}
    var onClear = props.onClear || function () {}
    var onKill = props.onKill || function () {}
    var busy = props.busy === undefined ? null : props.busy
    var FINISHED_TTL_MS = 120000
    var running = jobs.filter(function (job) { return job.status === 'running' })
    var finished = jobs.filter(function (job) { return job.status !== 'running' })
    var recent = finished.filter(function (job) {
      var at = job.finishedAt || job.completedAt || job.updatedAt || job.startedAt
      return !at || (Date.now() - Number(at)) < FINISHED_TTL_MS
    })
    if (running.length === 0 && recent.length === 0) return null
    var visible = running.length > 0 ? jobs : recent
    var first = running[0] || recent[0]
    var title = running.length > 0
      ? (running.length === 1 ? 'Waiting on Tiiny' : 'Waiting on ' + running.length + ' Tiiny jobs')
      : 'Tiiny finished'
    return h('div', { className: 'tiiny-live' },
      h('div', { className: 'tiiny-live-head' },
        running.length > 0 ? h('span', { className: 'tiiny-spin' }) : h('span', { className: 'tiiny-dot' }),
        h('span', { className: 'tiiny-live-title' }, title),
        h('span', { className: 'tiiny-live-progress', title: first.progress || first.result || '' },
          (running.length > 0 ? '' : '\u2713 ') + (first.label || '')
            + (first.progress && running.length > 0 ? ' \u00b7 ' + first.progress : '')
            + (running.length === 0 && first.result ? ' \u00b7 ' + first.result : '')
            + (running.length === 0 && !first.result && first.error ? ' \u00b7 ' + first.error : '')),
        visible.length > 1 || running.length === 0
          ? h('button', { type: 'button', className: 'tiiny-live-toggle', onClick: onToggle },
            open ? 'Hide' : (visible.length > 1 ? 'Details (' + visible.length + ')' : 'Details'))
          : null,
        running.length === 0 && visible.length > 0
          ? h('button', { type: 'button', className: 'tiiny-live-toggle', title: 'Remove finished jobs from this strip', onClick: onClear }, 'Clear')
          : null
      ),
      running.length > 0 && typeof first.percent === 'number'
        ? h('div', { className: 'tiiny-live-bar' }, h('span', { style: { width: Math.max(2, first.percent) + '%' } }))
        : null,
      open
        ? h('div', { className: 'tiiny-live-list' }, visible.map(function (job) {
          var isRunning = job.status === 'running'
          return h('div', { className: 'tiiny-live-row', key: job.id },
            h('div', { className: 'tiiny-live-row-main' },
              h('div', { className: 'tiiny-live-row-title' }, job.label || job.kind),
              h('div', { className: 'tiiny-live-row-sub' },
                (isRunning ? (job.progress || 'starting') : (job.status === 'completed' ? 'completed' : job.status + (job.error ? ' \u00b7 ' + job.error : '')))),
              isRunning && typeof job.percent === 'number'
                ? h('div', { className: 'tiiny-live-bar' }, h('span', { style: { width: Math.max(2, job.percent) + '%' } }))
                : null,
              !isRunning && job.result ? h('div', { className: 'tiiny-live-row-sub' }, job.result) : null
            ),
            isRunning
              ? h('button', { type: 'button', className: 'tiiny-btn small danger', disabled: busy === job.id, onClick: function () { onKill(job) } },
                busy === job.id ? h('span', { className: 'tiiny-spin' }) : null, busy === job.id ? 'Stopping\u2026' : 'Stop')
              : null
          )
        }))
        : null
    )
  }

  /**
   * Live "waiting on" strip above the composer: every Tiiny background job in
   * this session with its progress line and ETA, refreshed while one runs.
   */
  function TiinyLiveJobs(props) {
    var sessionId = props.sessionId
    var _jobs = useState([]), jobs = _jobs[0], setJobs = _jobs[1]
    var _open = useState(false), open = _open[0], setOpen = _open[1]
    var _busy = useState(null), busy = _busy[0], setBusy = _busy[1]

    useEffect(function () {
      var alive = true
      var timer = null

      async function poll() {
        var next = []
        try {
          var query = sessionId ? '?session=' + encodeURIComponent(sessionId) : ''
          var response = await fetch(API + '/jobs' + query, { cache: 'no-store' })
          if (!response.ok) throw new Error('bad status')
          var data = await response.json()
          if (!alive) return
          next = (data && data.jobs) || []
          setJobs(next)
        } catch (_) {
          if (!alive) return
          setJobs([])
        }
        if (!alive) return
        // Fast cadence while something runs, slow otherwise so new jobs still appear.
        var live = next.some(function (job) { return job.status === 'running' })
        timer = setTimeout(poll, live ? 2000 : 8000)
      }

      poll()
      return function () { alive = false; if (timer) clearTimeout(timer) }
    }, [sessionId])

    // A finished job is news for a moment, not a permanent fixture: keep it for
    // two minutes, and never render the strip when nothing is running and nothing
    // just finished. Six completed renders used to sit there forever.
    var FINISHED_TTL_MS = 120000
    var running = jobs.filter(function (job) { return job.status === 'running' })
    var finished = jobs.filter(function (job) { return job.status !== 'running' })
    var recent = finished.filter(function (job) {
      var at = job.finishedAt || job.completedAt || job.updatedAt || job.startedAt
      return !at || (Date.now() - Number(at)) < FINISHED_TTL_MS
    })
    if (running.length === 0 && recent.length === 0) return null
    var visible = running.length > 0 ? jobs : recent

    function clearFinished() {
      setJobs(running)
      request('/job/clear', { method: 'POST', body: JSON.stringify({ session: sessionId ?? null }) })
        .catch(function () {})
        .then(function () {})
    }

    function kill(job) {
      setBusy(job.id)
      request('/job/kill', { method: 'POST', body: JSON.stringify({ id: job.id }) })
        .catch(function () {})
        .then(function () { setBusy(null) })
    }

    return h(TiinyLiveStrip, {
      jobs: jobs,
      open: open,
      onToggle: function () { setOpen(!open) },
      onClear: clearFinished,
      onKill: kill,
      busy: busy,
    })
  }

  function TiinyIcon(props) {
    var size = props && props.size ? props.size : 16
    return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
      h('rect', { x: 4, y: 7, width: 16, height: 10, rx: 2.4, stroke: 'currentColor', strokeWidth: 1.6 }),
      h('path', { d: 'M8 11h8M8 14h4', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
      h('path', { d: 'M9 7V5.5M15 7V5.5M9 18.5V17M15 18.5V17', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' })
    )
  }

  var inject = ['slots', 'sessions', 'locale', 'uiConversation', 'remote']

  /** One global stylesheet: the overlay notice renders outside the Settings page. */
  function installStyles() {
    if (document.getElementById('dsh-tiiny-css')) return function () {}
    var style = document.createElement('style')
    style.id = 'dsh-tiiny-css'
    style.textContent = css
    document.head.appendChild(style)
    return function () {
      if (style.parentNode) style.parentNode.removeChild(style)
    }
  }

  function apply(ctx) {
    if (typeof ctx.effect === 'function') ctx.effect(installStyles, 'dsh-tiiny: styles')
    else installStyles()

    if (ctx.locale && typeof ctx.locale.register === 'function') {
      ctx.effect(function () {
        return ctx.locale.register('tiiny', {
          en: { 'image.generated': 'Generated image', 'image.edited': 'Edited image' }
        })
      }, 'dsh-tiiny: locale')
    }

    ctx.slots.inject('shell.overlay', function () {
      return ctx.slots.register({
        name: 'shell.overlay',
        id: 'dsh-tiiny.load-notice',
        order: 50
      }, TiinyLoadNotice)
    })

    if (ctx.sessions) {
      ctx.effect(function () {
        return watchModelSelections(ctx, function (model) { void ensureTiinyModel(model) })
      }, 'dsh-tiiny: conversation model-switch watcher')
    }

    // Four focused sections instead of one long page. Each id is new, so the
    // shell adds a nav row beside the shipped ones; order keeps them together
    // after Agent presets. Every section shares TiinyPage, so the device header,
    // refresh, lock pill, and action feedback behave identically.
    var sections = [
      { id: 'tiiny', order: 60, label: 'Tiiny', component: TiinyOverviewSection },
      { id: 'tiiny-models', order: 61, label: 'Tiiny models', component: TiinyModelsSection },
      { id: 'tiiny-voice', order: 62, label: 'Tiiny voice', component: TiinyVoiceSection },
      { id: 'tiiny-connection', order: 63, label: 'Tiiny connection', component: TiinyAccessSection },
      { id: 'tiiny-defaults', order: 64, label: 'Tiiny defaults', component: TiinyDefaultsSection },
    ]
    sections.forEach(function (section) {
      ctx.slots.inject('settings.section', function () {
        return ctx.slots.register({
          name: 'settings.section',
          id: section.id,
          order: section.order,
          label: function () { return section.label }
        }, section.component)
      })
      ctx.slots.inject('settings.section.icon', function () {
        return ctx.slots.register({
          name: 'settings.section.icon',
          id: section.id,
          order: section.order,
          label: function () { return section.label }
        }, TiinyIcon)
      })
    })

    ctx.slots.inject('settings.models.provider-card', function () {
      return ctx.slots.register({
        name: 'settings.models.provider-card',
        key: 'llm-pi-ai',
        id: 'dsh-tiiny/provider-card',
        order: 100
      }, TiinyProviderCard)
    })

    if (typeof ctx.inject === 'function') {
      ctx.inject(['documentPreviews'], function (docCtx) {
        docCtx.effect(function () {
          return docCtx.documentPreviews.register({
            id: GLB_PREVIEW_ID,
            extensions: ['glb'],
            binaryExtensions: ['glb'],
            priority: 'extension',
            title: function () { return '3D model' },
            loading: 'bytes-complete',
            wrap: false
          })
        }, 'dsh-tiiny: glb preview metadata')

        docCtx.effect(function () {
          return docCtx.documentPreviews.register({
            id: VIDEO_PREVIEW_ID,
            extensions: ['mp4', 'm4v', 'webm', 'mov', 'ogv'],
            binaryExtensions: ['mp4', 'm4v', 'webm', 'mov', 'ogv'],
            priority: 'extension',
            title: function () { return 'Video' },
            loading: 'bytes-complete',
            wrap: false
          })
        }, 'dsh-tiiny: video preview metadata')

        docCtx.slots.inject('sidebar.right.tab.document', function () {
          return docCtx.slots.register({
            name: 'sidebar.right.tab.document',
            key: VIDEO_PREVIEW_ID,
            locale: 'tiiny'
          }, TiinyVideoDocumentBody)
        })

        docCtx.slots.inject('sidebar.right.tab.document', function () {
          return docCtx.slots.register({
            name: 'sidebar.right.tab.document',
            key: GLB_PREVIEW_ID,
            locale: 'tiiny'
          }, TiinyGlbDocumentBody)
        })

        docCtx.effect(function () {
          return docCtx.documentPreviews.register({
            id: AUDIO_PREVIEW_ID,
            extensions: ['wav', 'mp3', 'flac', 'ogg', 'oga', 'm4a'],
            binaryExtensions: ['wav', 'mp3', 'flac', 'ogg', 'oga', 'm4a'],
            priority: 'extension',
            title: function () { return 'Audio' },
            loading: 'bytes-complete',
            wrap: false
          })
        }, 'dsh-tiiny: audio preview metadata')

        docCtx.slots.inject('sidebar.right.tab.document', function () {
          return docCtx.slots.register({
            name: 'sidebar.right.tab.document',
            key: AUDIO_PREVIEW_ID,
            locale: 'tiiny'
          }, TiinyAudioDocumentBody)
        })

        docCtx.effect(function () {
          return docCtx.documentPreviews.register({
            id: TEXT_PREVIEW_ID,
            extensions: ['json', 'txt', 'log'],
            priority: 'extension',
            title: function () { return 'Text' },
            loading: 'bytes-complete',
            wrap: false
          })
        }, 'dsh-tiiny: text preview metadata')

        docCtx.slots.inject('sidebar.right.tab.document', function () {
          return docCtx.slots.register({
            name: 'sidebar.right.tab.document',
            key: TEXT_PREVIEW_ID,
            locale: 'tiiny'
          }, TiinyTextDocumentBody)
        })

        docCtx.effect(function () {
          return docCtx.documentPreviews.register({
            id: IMAGE_PREVIEW_ID,
            extensions: ['svg', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'],
            priority: 'extension',
            title: function () { return 'Image' },
            loading: 'bytes-complete',
            wrap: false
          })
        }, 'dsh-tiiny: image preview metadata')

        docCtx.slots.inject('sidebar.right.tab.document', function () {
          return docCtx.slots.register({
            name: 'sidebar.right.tab.document',
            key: IMAGE_PREVIEW_ID,
            locale: 'tiiny'
          }, TiinyImageDocumentBody)
        })
      })
    }

    ctx.slots.inject('conversation.input.dock', function () {
      return ctx.slots.register({
        name: 'conversation.input.dock',
        id: 'dsh-tiiny.live-jobs',
        order: 20,
        inject: function (sessionId) { return { sessionId: sessionId } }
      }, TiinyLiveJobs)
    })

    function readWorkspaceBytes(sessionId, path, signal) {
      return ctx.remote.workspaceFiles.readBytes(sessionId, path, {}, signal)
    }

    ctx.slots.inject('conversation.chat.turnTail', function () {
      return ctx.slots.register({
        name: 'conversation.chat.turnTail',
        id: 'dsh-tiiny/image-tail',
        locale: 'tiiny',
        inject: function (sessionId) {
          return {
            loadImage: Object.assign(
              function (attachment) { return ctx.uiConversation.imageUrl(sessionId, attachment) },
              { peek: function (attachment) { return ctx.uiConversation.peekImageUrl(sessionId, attachment) } }
            ),
            readBytes: function (path, signal) { return readWorkspaceBytes(sessionId, path, signal) }
          }
        }
      }, TiinyTurnTail)
    })

    ctx.slots.inject('tool.call.toolview', function () {
      return ctx.slots.register({
        name: 'tool.call.toolview',
        key: 'tiiny_image_to_3d',
        locale: 'tiiny',
        inject: function (sessionId) {
          return { readBytes: function (path, signal) { return readWorkspaceBytes(sessionId, path, signal) } }
        }
      }, Tiiny3dToolView)
    })

    ;['tiiny_text_to_video', 'tiiny_text_to_3d', 'tiiny_music'].forEach(function (toolName) {
      ctx.slots.inject('tool.call.toolview', function () {
        return ctx.slots.register({
          name: 'tool.call.toolview',
          key: toolName,
          locale: 'tiiny'
        }, TiinyArtifactToolView)
      })
    })

    ;['media_assemble', 'media_svg_animate', 'media_keyframes'].forEach(function (toolName) {
      ctx.slots.inject('tool.call.toolview', function () {
        return ctx.slots.register({
          name: 'tool.call.toolview',
          key: toolName,
          locale: 'tiiny'
        }, TiinyMediaArtifactView)
      })
    })

    ctx.slots.inject('tool.call.toolview', function () {
      return ctx.slots.register({
        name: 'tool.call.toolview',
        key: 'tiiny_image_generate',
        locale: 'tiiny'
      }, TiinyImageToolView)
    })

    ctx.slots.inject('tool.call.toolview', function () {
      return ctx.slots.register({
        name: 'tool.call.toolview',
        key: 'tiiny_image_edit',
        locale: 'tiiny'
      }, TiinyImageToolView)
    })
  }

  exports.apply = apply
  exports.inject = inject
  exports.__testing = { parseGlb, extractGlbGeometry, m4mul, m4perspective, ModelGrid, TiinyPage, TiinyOverviewSection, TiinyModelsSection, TiinyVoiceSection, TiinyAccessSection, TiinyDefaultsSection, modelRecency, timeAgo, TiinyLiveStrip, TiinyArtifactToolView, TiinyImageToolView, envelopeParts }
  return module.exports
}})
