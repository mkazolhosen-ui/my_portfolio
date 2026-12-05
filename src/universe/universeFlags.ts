const params = new URLSearchParams(window.location.search)

/** Add ?perf=1 to the address to show a small frame-rate readout while you measure performance. */
export const PERF_ENABLED = params.get('perf') === '1'

/** Add ?stage=off to show the plain project cards instead of the 3D explorer. */
export const STAGE_OFF = params.get('stage') === 'off'

/** Add ?lowpower=1 to force the stage's calm, low-power look, to see how it behaves on weak devices. */
export const LOW_POWER = params.get('lowpower') === '1'