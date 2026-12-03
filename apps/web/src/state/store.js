import { configureStore, createSlice } from "@reduxjs/toolkit";

const allowedThemes = ["light", "dark", "system"];
export function readPreferences(storage) {
  try {
    const theme = storage?.getItem("civicfix.theme");
    return {
      theme: allowedThemes.includes(theme) ? theme : "system",
      language: storage?.getItem("civicfix.language") === "hi" ? "hi" : "en",
      menuOpen: false,
    };
  } catch {
    return { theme: "system", language: "en", menuOpen: false };
  }
}
let storage;
try {
  storage = globalThis.localStorage;
} catch {
  /* Private mode still supports in-memory preferences. */
}
const slice = createSlice({
  name: "preferences",
  initialState: readPreferences(storage),
  reducers: {
    setTheme(state, { payload }) {
      state.theme = allowedThemes.includes(payload) ? payload : "system";
    },
    setLanguage(state, { payload }) {
      state.language = payload === "hi" ? "hi" : "en";
    },
    setMenuOpen(state, { payload }) {
      state.menuOpen = Boolean(payload);
    },
  },
});
export const { setTheme, setLanguage, setMenuOpen } = slice.actions;
export const preferencesReducer = slice.reducer;
export const store = configureStore({
  reducer: { preferences: preferencesReducer },
  devTools: import.meta.env?.DEV ?? false,
});
let previous = store.getState().preferences;
store.subscribe(() => {
  const next = store.getState().preferences;
  if (typeof document !== "undefined") {
    if (next.theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = next.theme;
    document.documentElement.lang = next.language;
  }
  try {
    if (next.theme !== previous.theme) {
      if (next.theme === "system") storage?.removeItem("civicfix.theme");
      else storage?.setItem("civicfix.theme", next.theme);
    }
    if (next.language !== previous.language)
      storage?.setItem("civicfix.language", next.language);
  } catch {
    /* Preference remains usable without storage. */
  }
  previous = next;
});
