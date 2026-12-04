import { createContext, useContext } from 'react'

// Contexto global: usuario, ajustes de la farmacia y botones
export const AppCtx = createContext(null)
export const useApp = () => useContext(AppCtx)
