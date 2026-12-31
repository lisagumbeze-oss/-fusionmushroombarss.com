'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type {
  ContactChannelsPublicConfig,
  ContactRedirectParams,
} from '@/lib/contact-channels';

export interface PageContactContext extends ContactRedirectParams {
  productName?: string;
  category?: string;
}

interface ContactChannelsContextValue {
  config: ContactChannelsPublicConfig;
  pageContext: PageContactContext | null;
  setPageContext: (ctx: PageContactContext | null) => void;
}

const DEFAULT_CONFIG: ContactChannelsPublicConfig = {
  enabled: false,
  whatsappEnabled: false,
  telegramEnabled: false,
  dock: {
    side: 'left',
    backToTop: true,
    showAfterScrollPx: 300,
  },
  iconStyle: 'brand',
  excludePages: ['/admin'],
  telegramClipboardFallback: false,
};

const ContactChannelsContext = createContext<ContactChannelsContextValue>({
  config: DEFAULT_CONFIG,
  pageContext: null,
  setPageContext: () => {},
});

export function ContactChannelsProvider({
  config,
  children,
}: {
  config: ContactChannelsPublicConfig;
  children: React.ReactNode;
}) {
  const [pageContext, setPageContextState] = useState<PageContactContext | null>(null);

  const setPageContext = useCallback((ctx: PageContactContext | null) => {
    setPageContextState(ctx);
  }, []);

  const value = useMemo(
    () => ({ config, pageContext, setPageContext }),
    [config, pageContext, setPageContext]
  );

  return (
    <ContactChannelsContext.Provider value={value}>
      {children}
    </ContactChannelsContext.Provider>
  );
}

export function useContactChannels(): ContactChannelsContextValue {
  return useContext(ContactChannelsContext);
}
