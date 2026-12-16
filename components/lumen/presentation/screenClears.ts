import type { LumenState } from "../lumenState";

type ClearFields = Pick<LumenState, "blank" | "black" | "clearBackground" | "logo">;

// Clear text: the background stays and the words go.
export const toggleClearText = (state: ClearFields): Partial<LumenState> => ({ blank: !state.blank, black: false, logo: false });

// Clear background: the words stay, on black.
export const toggleClearBackground = (state: ClearFields): Partial<LumenState> => ({ clearBackground: !state.clearBackground, black: false, logo: false });

export const toggleBlack = (state: ClearFields): Partial<LumenState> => ({ black: !state.black, blank: false, logo: false });

// The logo in place of the slide, until it's pressed again.
export const toggleLogo = (state: ClearFields): Partial<LumenState> => ({ logo: !state.logo, black: false });

export const showEverything = (): Partial<LumenState> => ({ blank: false, black: false, clearBackground: false, logo: false });

export const anythingCleared = (state: ClearFields) => state.blank || state.black || state.clearBackground || state.logo;
