import { createContext, useContext } from 'react'

/**
 * True while a failed session check hides the screen. Dialogs render outside the screen and
 * would stay visible and block the retry, so they close with it and return with it.
 */
export const ScreenHiddenContext = createContext(false)

export function useScreenHidden() {
  return useContext(ScreenHiddenContext)
}
