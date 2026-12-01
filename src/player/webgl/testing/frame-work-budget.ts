/** Counts calls, never time; exceeding it means the draw does `prepare`'s work. */
export const FRAME_WORK_BUDGET = {
  /** One full-screen quad: a still frame, a transition frame and a card layer's composite alike. */
  drawArrays: 1,
  /** The slide's own program, or the transition's. */
  useProgram: 1,
  /** A prepared frame uploads, allocates, mips and frees nothing. */
  texImage2D: 0,
  texSubImage2D: 0,
  texStorage2D: 0,
  generateMipmap: 0,
  createTexture: 0,
  deleteTexture: 0,
  /** A frame with no visible card never leaves the default framebuffer. */
  bindFramebuffer: 0,
} as const;

export const CARD_LAYER_BUDGET = { bindFramebuffer: 2, drawArrays: 1 } as const;
