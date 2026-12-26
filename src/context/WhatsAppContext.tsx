'use client';

import React, { createContext, useContext } from 'react';

const WhatsAppContext = createContext<boolean>(true);

export function WhatsAppProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <WhatsAppContext.Provider value={enabled}>
      {children}
    </WhatsAppContext.Provider>
  );
}

export function useWhatsAppEnabled(): boolean {
  return useContext(WhatsAppContext);
}
