'use client';

import { SETUP_RETURN_KEY } from '@/src/components/app/brand-intel/setupReturn';
import { IS_PRODUCTION } from '@/src/configs/env.config';
import posthog from 'posthog-js';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { BrandKeyDate, BrandProfileData, BrandProfileService, CustomFontEntry } from '@/src/api/BrandProfileService';
import PlaybookNotifications from './PlaybookNotifications';
import PlaybookHealth from './PlaybookHealth';
import { pbSectionId } from './PlaybookPanel';
import GoogleAdsChooser, { continueWithGoogle, GoogleAdsReturn } from './GoogleAdsChooser';
import GoogleAdsLinkPanel from './GoogleAdsLinkPanel';
import GoogleAdsModePicker from './GoogleAdsModePicker';
import TellJane from './TellJane';
import PlaybookWebsitePanel from '@/src/components/app/brand-intel/PlaybookWebsitePanel';
import type { PlaybookHealthData } from '@/src/api/BrandProfileService';
import { V3Service } from '@/src/api/V3Service';
import {
  AccountMetricItem,
  AccountMetricsData,
  AutoGenerateSettings,
  CalendarPerformanceData,
  ContentDraft,
  DailyPoint,
  PerformanceData,
  PerformancePost,
  SocialMediaAgentService,
  TrendKeyword,
  TrendsData,
  VideoDraft,
} from '@/src/api/SocialMediaAgentService';
import { InboxService } from '@/src/api/InboxService';
import { ToastService } from '@/src/utils/toast.util';
import { ToastTypeEnum } from '@/src/models/enum-models/ToastTypeEnum';
import ContentCalendarV2Tab from '@/src/components/app/social-media/content-calendar-v2/ContentCalendarV2Tab';
import {
  ConnectedAccountEntry,
  LinkedInPagesData,
  PlatformStatus,
  SocialConnectionService,
} from '@/src/api/SocialConnectionService';
import { AvailablePage, SocialAccountService } from '@/src/api/SocialAccountService';
import { AdFormat, CampaignService, DraftSummary, PlanVariant } from '@/src/api/CampaignService';
import { AdFormatGalleryCard } from '@/src/components/app/workspace/AdFormatGallery';
import { useAuth } from '@/src/providers/AuthProvider';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ReactNode } from 'react';
import { FaCheckCircle, FaFacebook, FaGoogle, FaInstagram, FaLinkedin, FaTiktok, FaWhatsapp } from 'react-icons/fa';
import { FaXTwitter } from 'react-icons/fa6';
import AutoGenerateTab from '@/src/components/app/social-media/AutoGenerateTab';
import StylePickerGallery from '@/src/components/app/social-media/StylePickerGallery';
import FontPickerGallery from '@/src/components/app/social-media/FontPickerGallery';
import CustomGuidesV2Gallery from '@/src/components/app/social-media/CustomGuidesV2Gallery';
import CustomGuidePreviewCard from '@/src/components/app/social-media/CustomGuidePreviewCard';
import CustomGuideV2PreviewCard from '@/src/components/app/social-media/CustomGuideV2PreviewCard';
import { CustomVisualGuide, CustomVisualGuideService } from '@/src/api/CustomVisualGuideService';
import { CustomVisualGuideV2, CustomVisualGuideV2Service } from '@/src/api/CustomVisualGuideV2Service';
import BlogGeneratorTab from '@/src/components/app/social-media/BlogGeneratorTab';
import BusinessPulsePanel from '@/src/components/app/workspace/BusinessPulsePanel';
import AgencyDashboard from '@/src/components/app/agency/AgencyDashboard';
import { AgencyService, BrandAccount, getActiveBrandId, setActiveBrandId } from '@/src/api/AgencyService';
import { getStyle } from '@/src/data/styleLibrary';
import { getFont, GOOGLE_FONTS_URL } from '@/src/data/fontLibrary';
import ContentGeneratorForm from '@/src/components/app/social-media/ContentGeneratorForm';
import ContentWizard from '@/src/components/app/social-media/ContentWizard/ContentWizard';
import ContentLibraryPage from '@/src/components/app/social-media/ContentLibrary/ContentLibraryPage';
import AccountConnectionBanner from '@/src/components/app/social-media/AccountConnectionBanner';
import DescribeVideoGenerator from '@/src/components/app/workspace/DescribeVideoGenerator';
import VisualEngineV2Panel from '@/src/components/app/workspace/visual-engine-v2/VisualEngineV2Panel';
import MultiClipComposer from '@/src/components/app/workspace/MultiClipComposer';
import JaneVideoChat from '@/src/components/app/workspace/JaneVideoChat';
import VideoEditForm from '@/src/components/app/workspace/VideoEditForm';
import VideoPolishForm from '@/src/components/app/workspace/VideoPolishForm';
import VideoProductionForm from '@/src/components/app/workspace/VideoProductionForm';
import SubmagicProductionForm from '@/src/components/app/workspace/SubmagicProductionForm';
import ZapCapProductionForm from '@/src/components/app/workspace/ZapCapProductionForm';
import UploadContentForm from '@/src/components/app/workspace/UploadContentForm';
import MarketIntelligencePage from '@/src/components/app/workspace/MarketIntelligencePage';
import AdminUsersPage from '@/src/components/app/workspace/AdminUsersPage';
import ListeningCurationPage from '@/src/components/app/workspace/ListeningCurationPage';
import { hasVideoSeed, takeAdTestSeed } from '@/src/utils/contentSeed';
import { userStorage } from '@/src/utils/userStorage.util';
import VerifyEmailModal from '@/components/VerifyEmailModal';
import { useEmailVerification } from '@/src/hooks/useEmailVerification';
import { HexColorPicker } from 'react-colorful';
import { JaneService, JaneFirstMessageResponse } from '@/src/api/JaneService';
import JaneWelcomeCard from '@/src/components/app/workspace/JaneWelcomeCard';
import { hexToColorName } from '@/src/utils/colorNamer';
import DraftCard from '@/src/components/app/social-media/DraftCard';
import SyncImageDialog from '@/src/components/app/social-media/SyncImageDialog';
import ConfirmDialog from '@/src/components/app/workspace/ConfirmDialog';
import ScheduledCard from '@/src/components/app/social-media/ScheduledCard';
import BillingPage from '@/src/components/app/workspace/BillingPage';
import CampaignsPage from '@/src/components/app/workspace/CampaignsPage';
import CampaignBuilderPage from '@/src/components/app/workspace/campaign-wizard/CampaignBuilderPage';
import type { WizardDraft } from '@/src/components/app/workspace/campaign-wizard/wizardDraft';
import CampaignOverviewPage from '@/src/components/app/workspace/campaign-wizard/CampaignOverviewPage';
import CampaignGrowthPage from '@/src/components/app/workspace/campaign-wizard/CampaignGrowthPage';
import { useFeatures } from '@/src/hooks/useFeatures';
import PageHeader from '@/src/components/app/atoms/PageHeader';
import CampaignWalletPage from '@/src/components/app/workspace/campaign-wizard/CampaignWalletPage';
import CampaignRevenuePage from '@/src/components/app/workspace/campaign-wizard/CampaignRevenuePage';
import HelpSupportPage from '@/src/components/app/workspace/HelpSupportPage';
import CreativesLibraryPage from '@/src/components/app/workspace/CreativesLibraryPage';
import InboxDashboard from '@/src/components/app/workspace/InboxDashboard';
import RecordsPanel from '@/src/components/app/workspace/RecordsPanel';
import { useIsMobile } from '@/src/hooks/useIsMobile';
import HomePage from '@/src/components/app/workspace/HomePage';
import EscalationsPage from '@/src/components/app/workspace/EscalationsPage';
import WorkspaceCreditBadge from '@/src/components/app/workspace/WorkspaceCreditBadge';
import WorkspaceAdWalletBadge from '@/src/components/app/workspace/WorkspaceAdWalletBadge';
import WorkspaceProfileDropdown from '@/src/components/app/workspace/WorkspaceProfileDropdown';
import TrialBanner from '@/src/components/app/atoms/TrialBanner';
import TrialEndingBanner from '@/src/components/app/atoms/TrialEndingBanner';
import TrialExpiredModal from '@/src/components/app/atoms/TrialExpiredModal';
import { hasActiveSubscription } from '@/src/utils/subscription.util';
import NotificationBell from '@/src/components/app/atoms/NotificationBell';
import NotificationsPanel from '@/src/components/app/workspace/NotificationsPanel';
import { useNotifications } from '@/src/providers/NotificationProvider';
import { BrandTooltip } from '@/src/components/app/workspace/BrandTooltip';
import { EventBus, EVENTS } from '@/src/services/EventBus';
import { AuthService } from '@/src/api/AuthService';
import { loadConnections, useConnectedAccounts } from '@/src/hooks/useConnectedAccounts';
import { keepInBrowser } from '@/src/utils/keepInBrowser.util';
import { metaConnectUrl } from '@/src/utils/metaConnect.util';

/* ── Icons ─────────────────────────────────────────────────────────────── */
const I = ({ n, s = 18, c = 'currentColor' }: { n: string; s?: number; c?: string }) => {
  const p: Record<string, ReactNode> = {
    users: (
      <>
        <path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
      </>
    ),
    sliders: <path d="M10 5H3M12 19H3M14 3v4M16 17v4M21 12h-9M21 19h-5M21 5h-7M8 10v4M8 12H3" />,
    replies: (
      <>
        <path d="M14 9a2 2 0 01-2 2H6l-4 4V4a2 2 0 012-2h8a2 2 0 012 2z" />
        <path d="M18 9h2a2 2 0 012 2v11l-4-4h-6a2 2 0 01-2-2v-1" />
      </>
    ),
    home: <path d="M3 12l9-8 9 8M5 11v8a1 1 0 001 1h4v-5h4v5h4a1 1 0 001-1v-8" />,
    inbox: (
      <>
        <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
        <path d="M5.45 5.11L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.45-6.89A2 2 0 0016.76 4H7.24a2 2 0 00-1.79 1.11z" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </>
    ),
    chart: <path d="M18 20V10M12 20V4M6 20v-6" />,
    megaphone: <path d="M3 11l14-6v14L3 13v-2zM3 11H2a1 1 0 00-1 1v0a1 1 0 001 1h1M7 18l1 3" />,
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    globe: (
      <>
        <circle cx="12" cy="12" r="10" />
        <line x1="2" y1="12" x2="22" y2="12" />
        <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z" />
      </>
    ),
    book: (
      <>
        <path d="M4 19.5A2.5 2.5 0 016.5 17H20" />
        <path d="M4 4.5A2.5 2.5 0 016.5 2H20v20H6.5A2.5 2.5 0 014 19.5z" />
      </>
    ),
    file: (
      <>
        <path d="M13 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V9z" />
        <polyline points="13 2 13 9 20 9" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
      </>
    ),
    send: (
      <>
        <line x1="22" y1="2" x2="11" y2="13" />
        <polygon points="22 2 15 22 11 13 2 9 22 2" />
      </>
    ),
    check: <polyline points="20 6 9 17 4 12" />,
    x: (
      <>
        <line x1="18" y1="6" x2="6" y2="18" />
        <line x1="6" y1="6" x2="18" y2="18" />
      </>
    ),
    edit: (
      <>
        <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
        <path d="M18.5 2.5a2.12 2.12 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
      </>
    ),
    more: (
      <>
        <circle cx="12" cy="5" r="1.6" fill={c} stroke="none" />
        <circle cx="12" cy="12" r="1.6" fill={c} stroke="none" />
        <circle cx="12" cy="19" r="1.6" fill={c} stroke="none" />
      </>
    ),
    mic: (
      <>
        <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
        <path d="M19 10v2a7 7 0 01-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="23" />
        <line x1="8" y1="23" x2="16" y2="23" />
      </>
    ),
    bell: <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" />,
    trending: (
      <>
        <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
        <polyline points="17 6 23 6 23 12" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </>
    ),
    heart: (
      <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />
    ),
    eye: (
      <>
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    arrowUp: (
      <>
        <line x1="12" y1="19" x2="12" y2="5" />
        <polyline points="5 12 12 5 19 12" />
      </>
    ),
    refresh: (
      <>
        <polyline points="23 4 23 10 17 10" />
        <path d="M20.49 15a9 9 0 11-2.12-9.36L23 10" />
      </>
    ),
    trash: (
      <>
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
      </>
    ),
    copy: (
      <>
        <rect x="9" y="9" width="13" height="13" rx="2" />
        <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
      </>
    ),
    plus: (
      <>
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
      </>
    ),
    image: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21 15 16 10 5 21" />
      </>
    ),
    share: (
      <>
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
        <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
      </>
    ),
    calendarPlus: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18M12 14v4M10 16h4" />
      </>
    ),
    help: (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </>
    ),
    chevronRight: <polyline points="9 18 15 12 9 6" />,
    logout: (
      <>
        <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </>
    ),
    upload: (
      <>
        <polyline points="16 16 12 12 8 16" />
        <line x1="12" y1="12" x2="12" y2="21" />
        <path d="M20.39 18.39A5 5 0 0018 9h-1.26A8 8 0 103 16.3" />
      </>
    ),
    sparkle: (
      <path
        d="M12 2l2.09 6.26L20 10.27l-4.47 3.88L16.18 21 12 17.77 7.82 21l.63-6.85L4 10.27l5.91-1.01z"
        strokeLinejoin="round"
      />
    ),
    filter: <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />,
    bookmark: <path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z" />,
    video: (
      <>
        <polygon points="23 7 16 12 23 17 23 7" />
        <rect x="1" y="5" width="15" height="14" rx="2" />
      </>
    ),
    paperclip: (
      <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" />
    ),
    broom: (
      <>
        <path d="M3 21l9-9" />
        <path d="M12.22 6.22L16 2l6 6-3.78 3.78a3 3 0 01-4.24 0l-1.76-1.76a3 3 0 010-4.24z" />
        <path d="M11 13H3l1.5 7h5L11 13z" />
      </>
    ),
  };
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke={c}
      strokeWidth="1.8"
      style={{ flexShrink: 0, display: 'block' }}
    >
      {p[n]}
    </svg>
  );
};

/* ── Guided Tour ─────────────────────────────────────────────────────────── */
type TourStepDef = { target: string; title: string; body: string; radius?: number };

const TOUR_STEPS: TourStepDef[] = [
  {
    // Product-restructure redesign: Home replaced the old chat-first
    // landing (see PRIMARY_NAV above) — this step now introduces the
    // dashboard instead of the Jane Agent box that used to sit here.
    target: 'tnav-home',
    title: 'Your dashboard',
    body: 'Quick shortcuts to create content, run campaigns, manage messages, and a look at how your brand is doing.',
  },
  {
    target: 'tnav-schedule',
    title: 'Create & Schedule Content',
    body: 'Generate AI posts for all platforms, review drafts, and schedule everything from one tab.',
  },
  {
    target: 'tnav-connections',
    title: 'Connect Social Accounts',
    body: 'Link Instagram, Facebook, LinkedIn, and WhatsApp to publish and track from inside URI.',
  },
  {
    target: 'tnav-performance',
    title: 'Track Your Performance',
    body: 'Monitor reach, engagement, and growth across every connected platform at a glance.',
  },
  // The Brand Playbook and Market Intelligence steps that used to live here
  // pointed at primary-sidebar buttons that no longer exist post-restructure
  // (PRIMARY_NAV above) — both features still exist and still work, just
  // without a discoverable home yet, so introducing them here would point
  // at nothing. Re-add once their real destination in the new nav is built.
  {
    target: 'tour-notification-area',
    title: 'Stay Updated',
    body: 'Notifications, credit balance, and your profile menu are always a click away from here.',
    radius: 8,
  },
  {
    target: 'tnav-schedule',
    title: "Let's Create Your First Post",
    body: 'Head to Create Content to generate AI-drafted posts for all your platforms in seconds.',
  },
];

const TOUR_ICONS: Record<string, ReactNode> = {
  'tour-jane-agent': (
    <svg viewBox="0 0 52 52" width={44} height={44} fill="none">
      <rect width="52" height="52" rx="14" fill="rgba(255,255,255,.12)" />
      <circle cx="26" cy="22" r="7" stroke="#fff" strokeWidth="2" />
      <path d="M14 38c0-6.627 5.373-12 12-12s12 5.373 12 12" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <circle cx="26" cy="22" r="2.5" fill="#fff" />
    </svg>
  ),
  'tnav-schedule': (
    <svg viewBox="0 0 52 52" width={44} height={44} fill="none">
      <rect width="52" height="52" rx="14" fill="rgba(255,255,255,.12)" />
      <rect x="14" y="18" width="24" height="18" rx="3" stroke="#fff" strokeWidth="2" />
      <path d="M20 14v6M32 14v6M14 26h24" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <path d="M21 32h4M27 32h4" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
  'tnav-connections': (
    <svg viewBox="0 0 52 52" width={44} height={44} fill="none">
      <rect width="52" height="52" rx="14" fill="rgba(255,255,255,.12)" />
      <circle cx="18" cy="26" r="5" stroke="#fff" strokeWidth="2" />
      <circle cx="36" cy="17" r="4" stroke="#fff" strokeWidth="2" />
      <circle cx="36" cy="35" r="4" stroke="#fff" strokeWidth="2" />
      <path d="M23 24l9-6M23 28l9 6" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
  'tnav-performance': (
    <svg viewBox="0 0 52 52" width={44} height={44} fill="none">
      <rect width="52" height="52" rx="14" fill="rgba(255,255,255,.12)" />
      <path d="M13 36l8-11 7 6 8-13 5 4" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  'tnav-playbook': (
    <svg viewBox="0 0 52 52" width={44} height={44} fill="none">
      <rect width="52" height="52" rx="14" fill="rgba(255,255,255,.12)" />
      <path d="M18 38V16a2 2 0 012-2h14a2 2 0 012 2v22" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <path d="M14 38h24" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <path d="M23 22h6M23 27h6" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
  'tnav-intel': (
    <svg viewBox="0 0 52 52" width={44} height={44} fill="none">
      <rect width="52" height="52" rx="14" fill="rgba(255,255,255,.12)" />
      <circle cx="26" cy="26" r="10" stroke="#fff" strokeWidth="2" />
      <line x1="26" y1="16" x2="26" y2="36" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <path d="M16 26c0-3 4.5-8 10-8s10 5 10 8" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
  'tour-notification-area': (
    <svg viewBox="0 0 52 52" width={44} height={44} fill="none">
      <rect width="52" height="52" rx="14" fill="rgba(255,255,255,.12)" />
      <path
        d="M26 14c-5.523 0-10 4.477-10 10v6l-2 3h24l-2-3v-6c0-5.523-4.477-10-10-10z"
        stroke="#fff"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M23 35a3 3 0 006 0" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
  'tour-chat-input': (
    <svg viewBox="0 0 52 52" width={44} height={44} fill="none">
      <rect width="52" height="52" rx="14" fill="rgba(255,255,255,.12)" />
      <rect x="12" y="17" width="28" height="18" rx="5" stroke="#fff" strokeWidth="2" />
      <path d="M19 35l-3 5 5-3" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19 25h14M19 29h8" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
};

type ArrowDir = 'left' | 'right' | 'top' | 'bottom';

function getCardLayout(
  rect: DOMRect,
  cardW: number,
  cardH: number
): { top: number; left: number; arrowDir: ArrowDir; arrowOffset: string } {
  const pad = 16;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clampTop = (t: number) => Math.min(Math.max(t, pad), vh - cardH - pad);
  const clampLeft = (l: number) => Math.min(Math.max(l, pad), vw - cardW - pad);

  if (rect.right + cardW + pad + 12 < vw) {
    const top = clampTop(rect.top + rect.height / 2 - cardH / 2);
    const arrowPct = Math.round(((rect.top + rect.height / 2 - top) / cardH) * 100);
    return { top, left: rect.right + pad, arrowDir: 'left', arrowOffset: `${Math.min(Math.max(arrowPct, 15), 85)}%` };
  }
  if (rect.left - cardW - pad - 12 > 0) {
    const top = clampTop(rect.top + rect.height / 2 - cardH / 2);
    const arrowPct = Math.round(((rect.top + rect.height / 2 - top) / cardH) * 100);
    return {
      top,
      left: rect.left - cardW - pad,
      arrowDir: 'right',
      arrowOffset: `${Math.min(Math.max(arrowPct, 15), 85)}%`,
    };
  }
  if (rect.bottom + cardH + pad + 12 < vh) {
    const left = clampLeft(rect.left + rect.width / 2 - cardW / 2);
    const arrowPct = Math.round(((rect.left + rect.width / 2 - left) / cardW) * 100);
    return { top: rect.bottom + pad, left, arrowDir: 'top', arrowOffset: `${Math.min(Math.max(arrowPct, 15), 85)}%` };
  }
  const left = clampLeft(rect.left + rect.width / 2 - cardW / 2);
  const arrowPct = Math.round(((rect.left + rect.width / 2 - left) / cardW) * 100);
  return {
    top: rect.top - cardH - pad,
    left,
    arrowDir: 'bottom',
    arrowOffset: `${Math.min(Math.max(arrowPct, 15), 85)}%`,
  };
}

function TourArrow({ dir, offset }: { dir: ArrowDir; offset: string }) {
  const base: React.CSSProperties = { position: 'absolute', width: 0, height: 0 };
  const styles: Record<ArrowDir, React.CSSProperties> = {
    left: {
      ...base,
      left: -9,
      top: offset,
      transform: 'translateY(-50%)',
      borderTop: '9px solid transparent',
      borderBottom: '9px solid transparent',
      borderRight: '9px solid #C2185B',
    },
    right: {
      ...base,
      right: -9,
      top: offset,
      transform: 'translateY(-50%)',
      borderTop: '9px solid transparent',
      borderBottom: '9px solid transparent',
      borderLeft: '9px solid #C2185B',
    },
    top: {
      ...base,
      top: -9,
      left: offset,
      transform: 'translateX(-50%)',
      borderLeft: '9px solid transparent',
      borderRight: '9px solid transparent',
      borderBottom: '9px solid #C2185B',
    },
    bottom: {
      ...base,
      bottom: -9,
      left: offset,
      transform: 'translateX(-50%)',
      borderLeft: '9px solid transparent',
      borderRight: '9px solid transparent',
      borderTop: '9px solid #C2185B',
    },
  };
  return <div style={styles[dir]} />;
}

function GuidedTour({ onDone }: { onDone: (navigate?: boolean) => void }) {
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [visible, setVisible] = useState(false);
  const total = TOUR_STEPS.length;
  const current = TOUR_STEPS[step];
  const CARD_W = 276;
  const CARD_H = 280;

  useEffect(() => {
    let cancelled = false;
    const update = () => {
      const el = document.getElementById(current.target);
      if (!el || cancelled) return;
      setRect(el.getBoundingClientRect());
      setVisible(false);
      setTimeout(() => {
        if (!cancelled) setVisible(true);
      }, 50);
    };
    update();
    window.addEventListener('resize', update);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', update);
    };
  }, [step, current.target]);

  const advance = () => {
    if (step < total - 1) setStep((s) => s + 1);
    else onDone(true);
  };

  if (!rect) return null;

  const pad = 6;
  const { top: cardTop, left: cardLeft, arrowDir, arrowOffset } = getCardLayout(rect, CARD_W, CARD_H);
  const spotR = current.radius ?? 8;

  return (
    <>
      {/* Spotlight: box-shadow creates the dim surround, no separate backdrop */}
      <div
        style={{
          position: 'fixed',
          top: rect.top - pad,
          left: rect.left - pad,
          width: rect.width + pad * 2,
          height: rect.height + pad * 2,
          borderRadius: spotR + pad,
          zIndex: 9997,
          pointerEvents: 'none',
          boxShadow: '0 0 0 9999px rgba(10,3,8,0.42), 0 0 0 3px #C2185B, 0 0 22px rgba(194,24,91,.55)',
          animation: 'tourRingPulse 1.8s ease-in-out infinite',
          transition:
            'top .38s cubic-bezier(.34,1.56,.64,1), left .38s cubic-bezier(.34,1.56,.64,1), width .38s cubic-bezier(.34,1.56,.64,1), height .38s cubic-bezier(.34,1.56,.64,1)',
        }}
      />
      {/* Clickable backdrop (behind spotlight) to allow skip on outside click */}
      <div onClick={() => onDone()} style={{ position: 'fixed', inset: 0, zIndex: 9996, cursor: 'default' }} />
      {/* Card */}
      <div
        style={{
          position: 'fixed',
          top: cardTop,
          left: cardLeft,
          width: CARD_W,
          zIndex: 9999,
          background: 'linear-gradient(145deg, #C2185B 0%, #7b0d3d 100%)',
          borderRadius: 18,
          padding: '20px 20px 18px',
          color: '#fff',
          boxShadow: '0 28px 72px rgba(136,14,79,.5), 0 4px 20px rgba(0,0,0,.35)',
          opacity: visible ? 1 : 0,
          transform: visible ? 'scale(1)' : 'scale(0.94)',
          transition:
            'opacity .22s ease, transform .3s cubic-bezier(.34,1.56,.64,1), top .38s cubic-bezier(.34,1.56,.64,1), left .38s cubic-bezier(.34,1.56,.64,1)',
          fontFamily: 'var(--wf,sans-serif)',
        }}
      >
        <TourArrow dir={arrowDir} offset={arrowOffset} />
        <div style={{ marginBottom: 14 }}>{TOUR_ICONS[current.target]}</div>
        <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 6, lineHeight: 1.25 }}>{current.title}</div>
        <div style={{ fontSize: 12.5, lineHeight: 1.6, opacity: 0.88, marginBottom: 18 }}>{current.body}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 16 }}>
          {TOUR_STEPS.map((_, i) => (
            <div
              key={i}
              style={{
                height: 6,
                width: i === step ? 20 : 6,
                borderRadius: 3,
                background: i === step ? '#fff' : 'rgba(255,255,255,.35)',
                transition: 'all .3s cubic-bezier(.34,1.56,.64,1)',
              }}
            />
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button
            type="button"
            onClick={() => onDone()}
            style={{
              background: 'none',
              border: 'none',
              color: 'rgba(255,255,255,.65)',
              fontSize: 12.5,
              fontWeight: 600,
              cursor: 'pointer',
              fontFamily: 'inherit',
              padding: '6px 2px',
            }}
          >
            Skip
          </button>
          <button
            type="button"
            onClick={advance}
            onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.04)')}
            onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
            style={{
              background: '#fff',
              color: '#7b0d3d',
              border: 'none',
              padding: '9px 22px',
              borderRadius: 10,
              fontSize: 13,
              fontWeight: 800,
              cursor: 'pointer',
              fontFamily: 'inherit',
              boxShadow: '0 2px 10px rgba(0,0,0,.18)',
              transition: 'transform .15s ease',
            }}
          >
            {step === total - 1 ? 'Done ✓' : 'Next →'}
          </button>
        </div>
      </div>
    </>
  );
}

/* ── Shared UI ──────────────────────────────────────────────────────────── */
const JaneAvatar = ({ size = 32, pulse = false }: { size?: number; pulse?: boolean }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: '50%',
      background: 'linear-gradient(135deg,#880E4F,#E91E63)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      position: 'relative',
    }}
  >
    <span style={{ color: '#fff', fontWeight: 800, fontSize: size * 0.38 }}>J</span>
    {pulse && (
      <div
        style={{
          position: 'absolute',
          bottom: -1,
          right: -1,
          width: size * 0.3,
          height: size * 0.3,
          borderRadius: '50%',
          background: '#4caf50',
          border: '2px solid #1a0a12',
          boxShadow: '0 0 6px rgba(76,175,80,.5)',
        }}
      />
    )}
  </div>
);

const UserAvatar = ({ size = 32, initials = 'You' }: { size?: number; initials?: string }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: '50%',
      background: '#2a1520',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    }}
  >
    <span style={{ color: '#E91E63', fontWeight: 700, fontSize: size * 0.28 }}>{initials}</span>
  </div>
);

const PlatformDot = ({ p, s = 7 }: { p: string; s?: number }) => {
  const c: Record<string, string> = {
    instagram: '#c13584',
    linkedin: '#0a66c2',
    x: '#111',
    twitter: '#1da1f2',
    facebook: '#1877f2',
    tiktok: '#010101',
  };
  return (
    <div style={{ width: s, height: s, borderRadius: 2, background: c[p?.toLowerCase()] ?? '#999', flexShrink: 0 }} />
  );
};

type BadgeV = 'default' | 'muted' | 'success' | 'danger' | 'warning';
const Bd = ({ children, v = 'default' }: { children: ReactNode; v?: BadgeV }) => {
  const m: Record<BadgeV, { bg: string; c: string; b: string }> = {
    default: { bg: 'rgba(194,24,91,.1)', c: '#AD1457', b: 'rgba(194,24,91,.18)' },
    muted: { bg: 'rgba(0,0,0,.04)', c: '#888', b: 'rgba(0,0,0,.06)' },
    success: { bg: 'rgba(76,175,80,.08)', c: '#2e7d32', b: 'rgba(76,175,80,.15)' },
    danger: { bg: 'rgba(155,44,61,.08)', c: '#9b2c3d', b: 'rgba(155,44,61,.15)' },
    warning: { bg: 'rgba(255,193,7,.1)', c: '#f57f17', b: 'rgba(255,193,7,.2)' },
  };
  const s = m[v];
  return (
    <span
      style={{
        background: s.bg,
        color: s.c,
        border: `1px solid ${s.b}`,
        padding: '2px 8px',
        borderRadius: 5,
        fontSize: 10.5,
        fontWeight: 600,
      }}
    >
      {children}
    </span>
  );
};

// Removed unused platformGradient function

/* ── Unified post item type ─────────────────────────────────────────────── */
interface PostItem {
  id: string;
  status: 'queue' | 'draft' | 'scheduled' | 'published';
  platform: string;
  type?: string;
  pillar?: string;
  caption: string;
  hashtags?: string[];
  time?: string;
  dayIndex?: number; // 0-6 for this week
  comp?: number;
  lastEdited?: string;
  auto?: boolean;
  top?: boolean;
  eng?: number;
  reach?: string;
  saves?: number;
  comments?: number;
  shares?: number;
  pub?: string;
  image_url?: string;
  raw?: ContentDraft; // original API draft for approve/deny/delete
}

// Removed unused functions and constants: draftToItem, getMondayMs, WEEK_DAYS, statusColors, statusLabels

/* ══════════════════════════════════════════════════════════════════════════
   POSTING SCHEDULE PAGE (v3)
═══════════════════════════════════════════════════════════════════════════ */
type ContentTab = 'create' | 'drafts' | 'saved' | 'scheduled' | 'auto' | 'calendar-v2' | 'video' | 'library';

// A chosen (but not yet built) multi-plan audience selection from CampaignsPage —
// mirrors that file's own PendingVariants type. Threaded through here because it
// lives in a CampaignsPage-local ref that gets wiped when that page unmounts for
// the video-quality hand-off and remounts on return.
type PendingVariants = { variants: PlanVariant[]; variantGroupId: string };
type VideoPolishHandoff = { file: File; returnThreadId: string; pendingVariants?: PendingVariants };

// A per-page pill switcher lived here briefly — replaced by a single
// persistent control in the mobile Topbar (search "SECTION SUBNAV DRAWER")
// that works the same way for every section with a sidebar subNav
// (Content Studio, Campaign Manager, Performance, Settings, Connected
// Accounts), not just this one, and reuses the exact same subNav arrays
// the desktop sidebar renders — one source of truth instead of a second,
// divergent mobile-only nav.

const ContentManagerPage = ({
  onJane,
  isMobile = false,
  requireEmailVerification,
  janeMessage,
  janeGenerating,
  onAcceptJaneMessage,
  onDeclineJaneMessage,
  videoPolishHandoff,
  onReturnToCampaignFromPolish,
  initialTab,
  onOpenSectionNav,
}: {
  onJane: () => void;
  isMobile?: boolean;
  requireEmailVerification: (callback?: () => void) => boolean;
  janeMessage: JaneFirstMessageResponse | null;
  janeGenerating: boolean;
  onAcceptJaneMessage: () => void;
  onDeclineJaneMessage: () => void;
  // Jane Ads video-quality hand-off — see the note by videoTab's useEffect below.
  videoPolishHandoff?: VideoPolishHandoff | null;
  onReturnToCampaignFromPolish?: (url: string) => void;
  // Product-restructure redesign: lets the new Content Studio contextual
  // sidebar (PRIMARY_NAV's Content Studio sub-items) land directly on a
  // specific internal tab instead of always opening on Create — bumping a
  // counter alongside the tab (see contentStudioNavSeq below) is what makes
  // re-clicking the SAME sub-item while already on this page still work.
  initialTab?: { tab: ContentTab; seq: number };
  // Mobile has no sidebar — each dedicated page's own bold title doubles as
  // the section switcher trigger here too, same as SubPage's pages.
  onOpenSectionNav?: () => void;
}) => {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ContentTab>(initialTab?.tab ?? 'create');
  const activeTabRef = useRef<ContentTab>('create');
  const [drafts, setDrafts] = useState<ContentDraft[]>([]);
  const [savedDrafts, setSavedDrafts] = useState<ContentDraft[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [scheduled, setScheduled] = useState<ContentDraft[]>([]);
  const [autoSettings, setAutoSettings] = useState<AutoGenerateSettings | null>(null);
  const [loadingDrafts, setLoadingDrafts] = useState(false);
  const [draftsError, setDraftsError] = useState(false);
  const [loadingScheduled, setLoadingScheduled] = useState(false);
  const [scheduledError, setScheduledError] = useState(false);
  const [loadingAuto, setLoadingAuto] = useState(false);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollAttemptsRef = useRef<number>(0);
  const MAX_POLL_ATTEMPTS = 18; // stop after ~2 minutes (3×3s + 3×5s + 12×10s)

  // Fast at first (image often ready in 10-20s), then back off
  const getPollInterval = (attempt: number): number => {
    if (attempt < 4) return 3000; // first 4 polls every 3s
    if (attempt < 8) return 5000; // next 4 polls every 5s
    return 10000; // rest every 10s
  };

  // Returns true if a draft still has image(s) being generated
  const hasPendingImage = (d: ContentDraft): boolean => {
    if (!d.has_image) return false;
    if (d.post_type === 'carousel') {
      const slides = (d as ContentDraft & { slides?: { image_url?: string }[] }).slides ?? [];
      return slides.some((s) => !s.image_url);
    }
    return !d.image_url;
  };

  // Multi-select scheduling
  const [selectedDraftIds, setSelectedDraftIds] = useState<Set<string>>(new Set());
  const [scheduleAllOpen, setScheduleAllOpen] = useState(false);
  const [scheduleAllAt, setScheduleAllAt] = useState('');
  // Opens "Schedule all", starting from the brand's next preferred posting time.
  const openScheduleAll = () => {
    setScheduleAllOpen(true);
    if (!scheduleAllAt) {
      BrandProfileService.getNextPostingTime().then((t) => {
        if (t) setScheduleAllAt((cur) => cur || t);
      });
    }
  };
  const [scheduleAllLoading, setScheduleAllLoading] = useState(false);
  const scheduleAllInProgress = useRef(false);
  // per-draft progress: null = pending, true = done, false = failed
  const [scheduleProgress, setScheduleProgress] = useState<Record<string, boolean | null>>({});
  // draft IDs that failed pre-validation because the platform account is not connected
  const [scheduleUnconnectedIds, setScheduleUnconnectedIds] = useState<Set<string>>(new Set());
  const [syncImageOpen, setSyncImageOpen] = useState(false);
  const [v3Enabled, setV3Enabled] = useState(false);
  const [loadingV3Status, setLoadingV3Status] = useState(true);
  // "Connect your social accounts" shows when the brand has no publishing account connected
  // (Facebook, Instagram, LinkedIn or TikTok) — from the shared connected-accounts tracker.
  const connectedAccounts = useConnectedAccounts();
  const [createMode, setCreateMode] = useState<'generate' | 'upload'>('generate');
  // The 4-step wizard is now the only Generate Content experience — this
  // compared-side-by-side-behind-a-toggle phase
  // (/Users/apple/.claude/plans/lovely-prancing-seahorse.md) is over. The old
  // classic ContentGeneratorForm block below is kept in place, not deleted,
  // as a safety net — `contentWizardEnabled` is always true now, so it's
  // unreachable rather than removed.
  const contentWizardEnabled = true;
  const [videoTab, setVideoTab] = useState<'generate' | 'produce' | 'submagic' | 'zapcap' | 'compose' | 'chat'>(
    // Edit Videos is hidden on prod, so prod opens on Generate.
    IS_PRODUCTION ? 'generate' : 'chat'
  );
  // The Generate tab is Describe It (DescribeVideoGenerator.tsx): a free-text brief with optional
  // reference images, then script -> scene images -> outcome-routed video. The older upload-first
  // generator is no longer offered; only its Saved Video Drafts list is kept (see below), because
  // that is where a saved video is posted from. Bumped when Describe It saves a draft so the list
  // shows it straight away.
  // Jane Ads hand-off (upload a video in a campaign -> optionally improve its
  // quality here -> come back to that exact thread). Lands on JaneVideoChat
  // ('chat', already the default tab) — confirmed this is the tool actually in
  // use; Video Polish (Reap) and Submagic were both considered and ruled out
  // (Reap has a hard 2-minute minimum baked into that vendor's API; Submagic
  // isn't the tool this product actually uses for video production).
  useEffect(() => {
    if (videoPolishHandoff) {
      setActiveTab('video');
      setVideoTab('chat');
    }
  }, [videoPolishHandoff]);
  // A Listening opportunity card recommended as a video lands here with its
  // brief pre-filled on Describe It — the honest "one click" for video,
  // since (unlike text) there's no single server-side call that produces a
  // finished video; the real flow is storyboard -> frames -> render, and the
  // owner reviews each step. Checked once on mount only.
  useEffect(() => {
    // Peek only — DescribeVideoGenerator does the real (destructive) read
    // itself once it mounts; taking it here would clear it first.
    if (hasVideoSeed()) {
      setActiveTab('video');
      setVideoTab('generate');
    }
  }, []);
  const [pendingProduceUrl, setPendingProduceUrl] = useState<string | null>(null);
  // Keep JaneVideoChat mounted after first visit so in-progress sessions survive tab switches
  const [janeEverMounted, setJaneEverMounted] = useState(false);
  const isJaneActive = activeTab === 'video' && videoTab === 'chat';

  const toggleDraftSelection = (id: string) => {
    setSelectedDraftIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Schedule each selected draft individually so failures are isolated per-platform.
  const handleScheduleAll = async () => {
    if (!scheduleAllAt || scheduleAllInProgress.current) return;
    const ids = Array.from(selectedDraftIds);
    if (!ids.length) return;

    const datetime = new Date(scheduleAllAt).toISOString();

    // Read connected platforms from the session cache (same key DraftCard uses).
    let connectedPlatforms: string[] = [];
    try {
      const raw = sessionStorage.getItem('social_connections_cache');
      if (raw) {
        const { data, timestamp } = JSON.parse(raw) as { data: string[]; timestamp: number };
        if (Date.now() - timestamp < 5 * 60 * 1000) connectedPlatforms = data ?? [];
      }
    } catch {
      /* noop */
    }

    // Pre-validate: platform account not connected — mark those as failed upfront.
    const unconnected = new Set(
      connectedPlatforms.length > 0
        ? ids.filter((id) => {
            const d = drafts.find((dr) => (dr.draft_id ?? dr.id ?? '') === id);
            const platform = d?.platform?.toLowerCase() ?? '';
            return platform && !connectedPlatforms.map((p) => p.toLowerCase()).includes(platform);
          })
        : []
    );
    setScheduleUnconnectedIds(unconnected);

    // Pre-validate: Instagram requires an image OR a video — mark those as failed upfront.
    // A video-uploaded draft correctly has video_url set and image_url null (see
    // upload_user_content on the backend) — checking image_url/has_image alone incorrectly
    // flagged every valid uploaded video as "no image" here, matching the backend's own
    // identical bug in ApprovalWorkflowService.approve_content (fixed alongside this).
    const instagramNoImage = new Set(
      ids.filter((id) => {
        if (unconnected.has(id)) return false; // already caught above
        const d = drafts.find((dr) => (dr.draft_id ?? dr.id ?? '') === id);
        return d?.platform?.toLowerCase() === 'instagram' && !d?.image_url && !d?.has_image && !d?.video_url;
      })
    );

    const initial: Record<string, boolean | null> = {};
    ids.forEach((id) => {
      initial[id] = unconnected.has(id) || instagramNoImage.has(id) ? false : null;
    });
    setScheduleProgress(initial);
    scheduleAllInProgress.current = true;
    setScheduleAllLoading(true);

    let succeeded = 0;
    let failed = unconnected.size + instagramNoImage.size;
    const succeededIds: string[] = [];

    for (const id of ids) {
      if (unconnected.has(id) || instagramNoImage.has(id)) continue;
      try {
        const response = await SocialMediaAgentService.approveContent({
          draft_ids: [id],
          schedule_option: 'schedule',
          scheduled_datetime: datetime,
        });
        // The backend answers status:true and lists a draft it did not accept in errors[].
        const ok = response.status === true && !response.responseData?.errors?.length;
        setScheduleProgress((prev) => ({ ...prev, [id]: ok }));
        if (ok) {
          succeeded++;
          succeededIds.push(id);
        } else {
          failed++;
        }
      } catch {
        setScheduleProgress((prev) => ({ ...prev, [id]: false }));
        failed++;
      }
    }

    scheduleAllInProgress.current = false;
    setScheduleAllLoading(false);

    // Remove succeeded IDs from selection so retries never re-submit an already-scheduled post.
    if (succeededIds.length > 0) {
      setSelectedDraftIds((prev) => {
        const next = new Set(prev);
        succeededIds.forEach((id) => next.delete(id));
        return next;
      });
    }

    const onlyPrevalidFailed = succeeded === 0 && failed === unconnected.size + instagramNoImage.size;
    if (onlyPrevalidFailed && unconnected.size > 0) {
      // All failures were unconnected accounts — don't show generic error toast (dialog explains it)
    } else if (instagramNoImage.size > 0 && succeeded === 0 && failed === instagramNoImage.size) {
      ToastService.showToast(
        `${instagramNoImage.size} Instagram post${instagramNoImage.size !== 1 ? 's' : ''} skipped — add an image or video first`,
        ToastTypeEnum.Warning
      );
    } else if (succeeded > 0) {
      ToastService.showToast(
        failed > 0
          ? `${succeeded} scheduled, ${failed} failed — check the results`
          : `${succeeded} post${succeeded !== 1 ? 's' : ''} scheduled`,
        failed > 0 ? ToastTypeEnum.Warning : ToastTypeEnum.Success
      );
    } else {
      ToastService.showToast('All posts failed to schedule', ToastTypeEnum.Error);
    }

    if (succeeded > 0) {
      fetchDrafts();
      fetchScheduled();
    }
    if (failed === 0) {
      setSelectedDraftIds(new Set());
      setScheduleAllOpen(false);
      setScheduleAllAt('');
      setScheduleProgress({});
    }
  };

  const fetchDrafts = useCallback(async (silent = false) => {
    if (!silent) setLoadingDrafts(true);
    setDraftsError(false);
    try {
      const [calendarRes, videoRes] = await Promise.all([
        SocialMediaAgentService.getContentCalendar(),
        SocialMediaAgentService.listVideoDrafts(),
      ]);
      if (calendarRes.status && calendarRes.responseData) {
        const allDrafts = calendarRes.responseData.drafts ?? [];
        // confirming: sent to the network, shown in Scheduled as "Publishing…" until it's confirmed.
        const EXCLUDE = new Set(['published', 'scheduled', 'approved', 'denied', 'replaced', 'confirming']);
        const filtered = allDrafts.filter((d: ContentDraft) => {
          const s = d.status;
          const a = d.approval_status;
          if (s) return !EXCLUDE.has(s);
          if (a) return a === 'pending';
          return true;
        });

        // Add video drafts not already present in the calendar (dedup by id)
        const calendarIds = new Set(filtered.map((d: ContentDraft) => d.id ?? d.draft_id).filter(Boolean));
        const extraVideoDrafts: ContentDraft[] = (videoRes.responseData ?? [])
          .filter((vd: VideoDraft) => !EXCLUDE.has(vd.status) && !calendarIds.has(vd.id))
          .map((vd: VideoDraft) => ({
            id: vd.id,
            draft_id: vd.id,
            platform: (vd.platforms ?? [])[0] ?? 'instagram',
            content: vd.content,
            video_url: vd.video_url,
            post_type: 'reel' as const,
            status: vd.status as ContentDraft['status'],
            created_at: vd.created_at,
            has_image: false,
          }));

        const merged = [...filtered, ...extraVideoDrafts].sort((a, b) => {
          const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
          const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
          return tb - ta;
        });

        setDrafts(merged);
        const stillPending = filtered.some(hasPendingImage);
        if (stillPending && activeTabRef.current === 'drafts' && pollAttemptsRef.current < MAX_POLL_ATTEMPTS) {
          const attempt = pollAttemptsRef.current;
          pollAttemptsRef.current += 1;
          pollTimerRef.current = setTimeout(() => fetchDrafts(true), getPollInterval(attempt));
        } else {
          pollAttemptsRef.current = 0;
        }
      } else {
        setDraftsError(true);
      }
    } catch {
      setDraftsError(true);
    } finally {
      if (!silent) setLoadingDrafts(false);
    }
  }, []);

  const fetchScheduled = useCallback(async (silent = false) => {
    if (!silent) {
      setLoadingScheduled(true);
      setScheduledError(false);
    }
    try {
      const r = await SocialMediaAgentService.getScheduled();
      if (r.status && r.responseData) {
        const items: ContentDraft[] = r.responseData.scheduled_drafts ?? [];
        setScheduled(items);
        // Keep refreshing while a post's confirmation is due, so "Publishing…"
        // turns into Published or Failed without a page reload.
        const stillPending = items.some((i) => hasPendingImage(i) || i.status === 'confirming');
        if (stillPending && activeTabRef.current === 'scheduled' && pollAttemptsRef.current < MAX_POLL_ATTEMPTS) {
          const attempt = pollAttemptsRef.current;
          pollAttemptsRef.current += 1;
          pollTimerRef.current = setTimeout(() => fetchScheduled(true), getPollInterval(attempt));
        } else {
          pollAttemptsRef.current = 0;
        }
      } else {
        setScheduledError(true);
      }
    } catch {
      setScheduledError(true);
    } finally {
      if (!silent) setLoadingScheduled(false);
    }
  }, []);

  const fetchSaved = useCallback(async (silent = false) => {
    if (!silent) setLoadingSaved(true);
    try {
      const response = await SocialMediaAgentService.getContentCalendar();
      if (response.status && response.responseData) {
        const saved = (response.responseData.drafts ?? []).filter(
          (d: ContentDraft) =>
            d.status === 'approved' || d.status === 'ready_to_publish' || (d.status as string) === 'publish_failed'
        );
        setSavedDrafts(saved);
        const stillPending = saved.some(hasPendingImage);
        if (stillPending && activeTabRef.current === 'saved' && pollAttemptsRef.current < MAX_POLL_ATTEMPTS) {
          const attempt = pollAttemptsRef.current;
          pollAttemptsRef.current += 1;
          pollTimerRef.current = setTimeout(() => fetchSaved(true), getPollInterval(attempt));
        } else {
          pollAttemptsRef.current = 0;
        }
      }
    } catch {
      /* no-op */
    } finally {
      if (!silent) setLoadingSaved(false);
    }
  }, []);

  const fetchAuto = useCallback(async () => {
    setLoadingAuto(true);
    try {
      const r = await SocialMediaAgentService.getAutoGenerateSettings();
      if (r.status && r.responseData) setAutoSettings(r.responseData);
    } catch {
      /* no-op */
    } finally {
      setLoadingAuto(false);
    }
  }, []);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab.tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTab?.seq]);

  useEffect(() => {
    activeTabRef.current = activeTab;
    if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    pollAttemptsRef.current = 0;
    setSelectedDraftIds(new Set());
    if (activeTab === 'drafts') fetchDrafts();
    if (activeTab === 'saved') fetchSaved();
    if (activeTab === 'scheduled') fetchScheduled();
    if (activeTab === 'auto') fetchAuto();
  }, [activeTab, fetchDrafts, fetchSaved, fetchScheduled, fetchAuto]);

  useEffect(() => {
    if (isJaneActive && !janeEverMounted) setJaneEverMounted(true);
  }, [isJaneActive, janeEverMounted]);

  useEffect(
    () => () => {
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    },
    []
  );

  // Refresh scheduled tab whenever a DraftCard successfully schedules a post.
  useEffect(() => {
    return EventBus.on(EVENTS.DRAFT_SCHEDULED, () => {
      fetchScheduled();
    });
  }, [fetchScheduled]);

  // Check V3 status and connections on mount
  useEffect(() => {
    const checkV3Status = async () => {
      console.log('🔍 [V3 Check - Workspace] Starting V3 status check...');
      try {
        const response = await V3Service.getStatus();
        console.log('✅ [V3 Check - Workspace] V3 status response:', response);
        if (response.status && response.responseData) {
          const isEnabled = response.responseData.use_v3_prompts;
          console.log('📊 [V3 Check - Workspace] V3 enabled:', isEnabled);
          setV3Enabled(isEnabled);
        } else {
          console.warn('⚠️ [V3 Check - Workspace] Invalid response format:', response);
          setV3Enabled(false);
        }
      } catch (error) {
        console.error('❌ [V3 Check - Workspace] Error checking V3 status:', error);
        setV3Enabled(false);
      } finally {
        console.log('✅ [V3 Check - Workspace] Setting loadingV3Status to false');
        setLoadingV3Status(false);
      }
    };


    checkV3Status();
  }, []);

  // Memoized deliberately: passed down as a prop to components (e.g.
  // ContentCalendarV2Tab) whose own effects key a poll interval on this
  // callback's identity — an unmemoized version here recreated it on every
  // WorkspaceDashboard re-render, silently restarting/breaking that poll.
  const handleGenerated = useCallback(() => {
    // Content Library replaced the old Drafts tab as the one place to review
    // generated content (see the dropped-tabs note below) — this still sent
    // people to that old, now-hidden tab instead, so "Done" from the wizard
    // (and Calendar/Auto-generate's own generate flows, which share this
    // same callback) looked like it ignored the redesign entirely.
    setActiveTab('library');
  }, []);
  const handleRefreshDrafts = useCallback(() => {
    if (activeTabRef.current === 'drafts') fetchDrafts();
  }, [fetchDrafts]);

  const handleConnectAccounts = () => {
    router.push('/workspace/?tab=connections');
  };

  // Drafts / Saved / Scheduled dropped from this visible row — Content
  // Library's own filter tabs (All/Drafts/Scheduled/Published/Archived)
  // already cover the exact same states in one table. The
  // underlying 'drafts' tab view is untouched and still real — programmatic
  // redirects (e.g. "Save to Drafts" from the video flow) still land on it
  // correctly, it just no longer has its own pill in this row. Calendar DOES
  // belong here though: "already reachable from the Content Studio sidebar"
  // was only ever true on desktop — that sidebar is desktop-only, and this
  // row is the one thing that also renders on mobile.
  const tabs: { key: ContentTab; label: string; count?: number; tooltip: string }[] = [
    { key: 'create', label: 'Create', tooltip: 'Generate new AI-powered posts for your social platforms' },
    {
      key: 'library',
      label: 'Library',
      tooltip: 'Manage, approve, schedule and track all your content in one table',
    },
    {
      key: 'calendar-v2',
      label: 'Calendar',
      tooltip: 'A 30-day content plan tailored to your brand',
    },
    {
      key: 'auto',
      label: 'Auto',
      tooltip: 'Configure automatic daily or weekly post generation using your brand profile',
    },
    {
      key: 'video',
      label: '🎬 Video',
      tooltip: 'Generate branded video Reels from storyboards or edit your own footage',
    },
  ];

  // The wizard and the Content Library are both self-contained,
  // dedicated-page experiences in their own approved designs (own compact
  // header, no surrounding tab bar) — showing them inside the classic
  // Content Manager chrome stacked two headers on top of each other and
  // squeezed the real page into leftover space.
  const wizardActive = activeTab === 'create' && createMode === 'generate' && contentWizardEnabled;
  const libraryActive = activeTab === 'library';
  const calendarV2Active = activeTab === 'calendar-v2';
  const autoActive = activeTab === 'auto';
  const videoActive = activeTab === 'video';
  const dedicatedPageActive = wizardActive || libraryActive || calendarV2Active || autoActive || videoActive;

  // Mobile has no sidebar — each dedicated page's own bold title doubles as
  // the section switcher trigger here, same fix as SubPage's pages (and the
  // same reason it moved there: a small chip up in the Topbar read as
  // nothing happening when tapped; the page's own title is the one thing
  // actually visible and obviously "this page" to tap on instead).
  const DedicatedTitle = ({ children }: { children: ReactNode }) =>
    isMobile && onOpenSectionNav ? (
      <button
        onClick={onOpenSectionNav}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          border: 'none',
          background: 'none',
          padding: 0,
          cursor: 'pointer',
          font: 'inherit',
          color: 'inherit',
        }}
      >
        <h2 style={{ fontSize: 15, fontWeight: 800, color: '#111', margin: 0, lineHeight: 1.2 }}>{children}</h2>
        <I n="chevronRight" s={12} c="#C2185B" />
      </button>
    ) : (
      <h2 style={{ fontSize: isMobile ? 15 : 17, fontWeight: 800, color: '#111', margin: 0, lineHeight: 1.2 }}>
        {children}
      </h2>
    );

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: dedicatedPageActive ? 'linear-gradient(180deg, #FCE4EC 0%, #FBF8F7 40%, #FAFAF8 100%)' : '#f8f7f5',
      }}
    >
      {/* Header */}
      {wizardActive ? (
        <div
          style={{
            padding: isMobile ? '10px 12px' : '16px 24px',
            background: '#fff',
            borderBottom: '1px solid #edecea',
          }}
        >
          <DedicatedTitle>Create Content</DedicatedTitle>
          <p style={{ fontSize: 12, color: '#999', margin: '2px 0 0' }}>
            Turn your ideas into high-performing content with AI.
          </p>
        </div>
      ) : libraryActive ? (
        <div
          style={{
            padding: isMobile ? '10px 12px' : '16px 24px',
            background: '#fff',
            borderBottom: '1px solid #edecea',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <DedicatedTitle>Content Library</DedicatedTitle>
            <p style={{ fontSize: 12, color: '#999', margin: '2px 0 0' }}>
              Manage, approve, schedule and track all your content.
            </p>
          </div>
          <button
            onClick={() => setActiveTab('create')}
            style={{
              border: 'none',
              borderRadius: 10,
              padding: '9px 16px',
              background: 'linear-gradient(135deg, #CD1B78 0%, #A01560 100%)',
              color: '#fff',
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            + Create Content
          </button>
        </div>
      ) : calendarV2Active ? (
        <div
          style={{
            padding: isMobile ? '10px 12px' : '16px 24px',
            background: '#fff',
            borderBottom: '1px solid #edecea',
          }}
        >
          <DedicatedTitle>Content Calendar</DedicatedTitle>
          <p style={{ fontSize: 12, color: '#999', margin: '2px 0 0' }}>
            A 30-day plan tailored to your brand — ad-ready posts, exact copy, built in.
          </p>
        </div>
      ) : autoActive ? (
        <div
          style={{
            padding: isMobile ? '10px 12px' : '16px 24px',
            background: '#fff',
            borderBottom: '1px solid #edecea',
          }}
        >
          <DedicatedTitle>Auto-Generate</DedicatedTitle>
          <p style={{ fontSize: 12, color: '#999', margin: '2px 0 0' }}>
            Jane keeps a steady stream of on-brand drafts flowing — no manual prompting needed.
          </p>
        </div>
      ) : videoActive ? (
        <div
          style={{
            padding: isMobile ? '10px 12px' : '16px 24px',
            background: '#fff',
            borderBottom: '1px solid #edecea',
          }}
        >
          <DedicatedTitle>🎬 Video</DedicatedTitle>
          <p style={{ fontSize: 12, color: '#999', margin: '2px 0 0' }}>
            Generate branded video Reels from storyboards or edit your own footage.
          </p>
        </div>
      ) : (
        <div
          style={{
            padding: isMobile ? '10px 12px 0' : '20px 24px 0',
            background: '#fff',
            borderBottom: '1px solid #edecea',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: isMobile ? 10 : 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {!isMobile && (
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: 'linear-gradient(135deg,#880E4F,#E91E63)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <I n="calendar" s={17} c="#fff" />
                </div>
              )}
              <div>
                <h2
                  style={{ fontSize: isMobile ? 14 : 16, fontWeight: 800, color: '#111', margin: 0, lineHeight: 1.2 }}
                >
                  Content Manager
                </h2>
                {!isMobile && (
                  <p style={{ fontSize: 11.5, color: '#999', margin: 0 }}>Create, review and schedule your posts</p>
                )}
              </div>
            </div>
            {/* Quick stats */}
            <div style={{ display: 'flex', gap: isMobile ? 10 : 12 }}>
              {drafts.length > 0 && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: isMobile ? 14 : 16, fontWeight: 800, color: '#C2185B', lineHeight: 1 }}>
                    {drafts.length}
                  </div>
                  <div style={{ fontSize: 10, color: '#aaa', fontWeight: 600 }}>DRAFTS</div>
                </div>
              )}
              {scheduled.length > 0 && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: isMobile ? 14 : 16, fontWeight: 800, color: '#0a66c2', lineHeight: 1 }}>
                    {scheduled.length}
                  </div>
                  <div style={{ fontSize: 10, color: '#aaa', fontWeight: 600 }}>SCHEDULED</div>
                </div>
              )}
            </div>
          </div>

          {/* Tab bar */}
          <div
            className="tab-scroll"
            style={
              {
                display: 'flex',
                gap: 2,
                overflowX: 'auto',
                WebkitOverflowScrolling: 'touch',
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
              } as React.CSSProperties
            }
          >
            {tabs.map((t) => {
              const active = activeTab === t.key;
              const icons: Record<ContentTab, string> = {
                create: 'plus',
                drafts: 'edit',
                saved: 'bookmark',
                scheduled: 'clock',
                'calendar-v2': 'calendar',
                auto: 'sparkle',
                video: 'video',
                library: 'file',
              };
              return (
                <BrandTooltip key={t.key} title={t.tooltip} placement="bottom" arrow>
                  <button
                    onClick={() => setActiveTab(t.key)}
                    style={{
                      padding: isMobile ? '8px 10px 9px' : '9px 14px 10px',
                      border: 'none',
                      background: 'none',
                      cursor: 'pointer',
                      fontSize: isMobile ? 12 : 13,
                      fontWeight: active ? 700 : 500,
                      fontFamily: 'var(--wf)',
                      color: active ? '#C2185B' : '#777',
                      borderBottom: active ? '2.5px solid #C2185B' : '2.5px solid transparent',
                      display: 'flex',
                      alignItems: 'center',
                      gap: isMobile ? 4 : 6,
                      whiteSpace: 'nowrap',
                      transition: 'color .15s',
                      outline: 'none',
                    }}
                  >
                    <I n={icons[t.key]} s={13} c={active ? '#C2185B' : '#aaa'} />
                    {t.label}
                    {t.count != null && t.count > 0 && (
                      <span
                        style={{
                          background: active ? '#C2185B' : '#ede9e8',
                          color: active ? '#fff' : '#777',
                          borderRadius: 20,
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 7px',
                          lineHeight: '16px',
                          minWidth: 18,
                          textAlign: 'center',
                        }}
                      >
                        {t.count}
                      </span>
                    )}
                  </button>
                </BrandTooltip>
              );
            })}
          </div>
        </div>
      )}

      {/* Content */}
      <div style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '12px' : '20px 24px' }}>
        {activeTab === 'create' && (
          <>
            {console.log(
              '🎨 [Render - Workspace] Create tab rendering. loadingV3Status:',
              loadingV3Status,
              'v3Enabled:',
              v3Enabled,
              'hasConnections:',
              connectedAccounts.hasAny
            )}
            {connectedAccounts.loaded && !connectedAccounts.hasAny && (
              <AccountConnectionBanner onConnect={handleConnectAccounts} />
            )}

            {/* Create mode switcher — hidden while the wizard is active (the
                only Generate Content experience now); shows in Upload
                Content mode so you can switch back to Generate. */}
            {!wizardActive && (
              <div
                style={{
                  marginBottom: 20,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', gap: 8 }}>
                  {(
                    [
                      { key: 'generate', label: '✨ Generate Content' },
                      { key: 'upload', label: '📤 Upload Content' },
                    ] as { key: 'generate' | 'upload'; label: string }[]
                  ).map((mode) => (
                    <button
                      key={mode.key}
                      onClick={() => setCreateMode(mode.key)}
                      style={{
                        flex: isMobile ? 1 : undefined,
                        padding: isMobile ? '8px 10px' : '8px 18px',
                        borderRadius: 10,
                        border: createMode === mode.key ? 'none' : '1.5px solid #E5E7EB',
                        background:
                          createMode === mode.key ? 'linear-gradient(135deg, #CD1B78 0%, #A01560 100%)' : '#fff',
                        color: createMode === mode.key ? '#fff' : '#6B7280',
                        fontSize: isMobile ? 12.5 : 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {createMode === 'generate' && contentWizardEnabled && (
              <>
                {janeMessage && (
                  <JaneWelcomeCard
                    message={janeMessage}
                    onAccept={onAcceptJaneMessage}
                    onDecline={onDeclineJaneMessage}
                    isGenerating={janeGenerating}
                  />
                )}
                <ContentWizard
                  onGenerated={handleGenerated}
                  requireEmailVerification={requireEmailVerification}
                  onSwitchToVideo={() => setActiveTab('video')}
                />
              </>
            )}

            {createMode === 'generate' && !contentWizardEnabled && (
              <>
                {!loadingV3Status && (
                  <div
                    style={{
                      marginBottom: 16,
                      padding: 12,
                      borderRadius: 8,
                      background: v3Enabled
                        ? 'linear-gradient(135deg, rgba(194, 24, 91, 0.1), rgba(142, 21, 69, 0.05))'
                        : 'rgba(229, 231, 235, 0.5)',
                      border: v3Enabled ? '1px solid rgba(194, 24, 91, 0.2)' : '1px solid #e5e7eb',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                      <div
                        style={{
                          background: v3Enabled ? 'linear-gradient(135deg, #C2185B, #8E1545)' : '#9ca3af',
                          color: '#fff',
                          borderRadius: 6,
                          padding: '6px 12px',
                          fontSize: 13,
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        {v3Enabled ? '✨ V3 Enabled' : 'V2 Standard'}
                      </div>
                      <span style={{ fontSize: 13, color: '#666' }}>
                        {v3Enabled
                          ? 'Using enhanced 10-block prompts with expanded vocabulary'
                          : 'Using standard 6-section prompt system'}
                      </span>
                    </div>
                    <a
                      href="/workspace?tab=playbook"
                      style={{
                        fontSize: 12,
                        color: '#C2185B',
                        textDecoration: 'none',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.textDecoration = 'underline')}
                      onMouseLeave={(e) => (e.currentTarget.style.textDecoration = 'none')}
                    >
                      {v3Enabled ? 'Manage' : 'Enable V3'}
                    </a>
                  </div>
                )}

                {/* PRD: Jane's First Message - show at top of create tab */}
                {janeMessage && (
                  <JaneWelcomeCard
                    message={janeMessage}
                    onAccept={onAcceptJaneMessage}
                    onDecline={onDeclineJaneMessage}
                    isGenerating={janeGenerating}
                  />
                )}

                <ContentGeneratorForm
                  onGenerated={handleGenerated}
                  requireEmailVerification={requireEmailVerification}
                />
              </>
            )}

            {createMode === 'upload' && (
              <UploadContentForm onGenerated={handleGenerated} requireEmailVerification={requireEmailVerification} />
            )}
          </>
        )}

        {/* The Generate Videos / Edit Videos switcher sits ABOVE the Jane chat. The chat is kept mounted in
            the block below (so a session survives tab switches), which used to render first and
            push these buttons underneath it whenever Edit Videos was selected. */}
        {activeTab === 'video' && (
          <>
            {/* 5 sub-tabs — horizontal scroll on mobile instead of wrapping,
                same pattern as the main Content Manager tab bar above. */}
            <div
              className={isMobile ? 'tab-scroll' : undefined}
              style={{
                display: 'flex',
                gap: 8,
                marginBottom: 20,
                ...(isMobile
                  ? ({
                      overflowX: 'auto',
                      WebkitOverflowScrolling: 'touch',
                      scrollbarWidth: 'none',
                      msOverflowStyle: 'none',
                    } as React.CSSProperties)
                  : { flexWrap: 'wrap' }),
              }}
            >
              {(
                [
                  // Produce/Zapcap/Compose stay hidden — still the legitimately
                  // redundant tools the Jul 31 2026 decision folded into Edit Videos (the Jane chat).
                  // Generate (storyboard -> frames -> outcome-routed video, see
                  // VideoStoryboardGenerator.tsx) is real, working, and no longer
                  // needs the URL-param side door it had before — un-hidden here.
                  { key: 'generate', label: '🎬 Generate Videos' },
                  { key: 'chat', label: '✦ Edit Videos' },
                  // { key: 'produce', label: '✨ Produce' },
                  // { key: 'zapcap', label: '⚡ Produce my video' },
                  // { key: 'compose', label: '🎞 Compose' },
                ] as { key: 'generate' | 'produce' | 'submagic' | 'zapcap' | 'compose' | 'chat'; label: string }[]
              )
                // Edit Videos hidden on prod.
                .filter((vt) => !(IS_PRODUCTION && vt.key === 'chat'))
                .map((vt) => (
                  <button
                    key={vt.key}
                    onClick={() => setVideoTab(vt.key)}
                    style={{
                      flexShrink: 0,
                      padding: isMobile ? '8px 14px' : '8px 18px',
                      borderRadius: 10,
                      border: videoTab === vt.key ? 'none' : '1.5px solid #E5E7EB',
                      background: videoTab === vt.key ? 'linear-gradient(135deg, #CD1B78 0%, #A01560 100%)' : '#fff',
                      color: videoTab === vt.key ? '#fff' : '#6B7280',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                      transition: 'all 0.15s',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {vt.label}
                  </button>
                ))}
            </div>
          </>
        )}

        {/* JaneVideoChat keep-alive: mounted once, hidden with CSS when not active */}
        {janeEverMounted && (
          <div style={{ display: isJaneActive ? undefined : 'none' }}>
            <JaneVideoChat
              onSaveToDrafts={() => setActiveTab('library')}
              isMobile={isMobile}
              // Both undefined outside the Jane Ads hand-off, so this chat's
              // normal flow renders exactly as it always has.
              initialFile={videoPolishHandoff?.file}
              onUseInCampaign={videoPolishHandoff ? onReturnToCampaignFromPolish : undefined}
            />
          </div>
        )}

        {activeTab === 'video' && (
          <>
            {videoTab === 'generate' && (
              <>
                <DescribeVideoGenerator onGoToDrafts={() => setActiveTab('library')} />
              </>
            )}
            {videoTab === 'produce' && (
              <VideoProductionForm
                sourceUrl={pendingProduceUrl}
                onComplete={() => {
                  setPendingProduceUrl(null);
                  setVideoTab('generate');
                }}
                onSaveToDrafts={() => {
                  setPendingProduceUrl(null);
                  setActiveTab('library');
                }}
              />
            )}
            {videoTab === 'submagic' && <SubmagicProductionForm onSaveToDrafts={() => setActiveTab('library')} />}
            {videoTab === 'zapcap' && (
              <ZapCapProductionForm
                sourceUrl={pendingProduceUrl}
                onSaveToDrafts={() => {
                  setPendingProduceUrl(null);
                  setActiveTab('library');
                }}
              />
            )}
            {videoTab === 'compose' && (
              <MultiClipComposer
                onSendToProduce={(url) => {
                  setPendingProduceUrl(url);
                  setVideoTab('zapcap');
                }}
              />
            )}
          </>
        )}

        {activeTab === 'library' && <ContentLibraryPage />}

        {activeTab === 'drafts' && (
          <>
            {loadingDrafts ? (
              <CMSpinner />
            ) : draftsError ? (
              <CMEmptyState message="Could not load drafts." retry={fetchDrafts} />
            ) : drafts.length === 0 ? (
              <CMEmptyState message="No drafts yet. Generate content from the Create tab." />
            ) : (
              <>
                {/* Selection action bar — appears when posts are selected */}
                {selectedDraftIds.size > 0 &&
                  (() => {
                    const selectedWithImages = drafts.filter((d) => {
                      const id = d.draft_id ?? d.id ?? '';
                      const hasImage =
                        d.post_type === 'carousel' ? (d.slides ?? []).some((s) => s.image_url) : !!d.image_url;
                      return selectedDraftIds.has(id) && hasImage;
                    });
                    const showSync = selectedWithImages.length >= 2;
                    const syncBtn = showSync ? (
                      <button
                        onClick={() => setSyncImageOpen(true)}
                        style={{
                          background: '#fff',
                          color: '#CD1B78',
                          border: '1.5px solid #CD1B78',
                          borderRadius: 8,
                          padding: isMobile ? '6px 10px' : '6px 14px',
                          fontSize: isMobile ? 12 : 13,
                          fontWeight: 700,
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        Sync Image
                      </button>
                    ) : null;
                    return isMobile ? (
                      <div
                        style={{
                          background: '#fff',
                          border: '1.5px solid #CD1B78',
                          borderRadius: 10,
                          padding: '8px 10px',
                          marginBottom: 14,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: 7,
                          }}
                        >
                          <span style={{ fontSize: 12, fontWeight: 600, color: '#CD1B78' }}>
                            {selectedDraftIds.size} post{selectedDraftIds.size > 1 ? 's' : ''} selected
                          </span>
                          <button
                            onClick={() => setSelectedDraftIds(new Set())}
                            style={{
                              background: 'none',
                              border: '1px solid #E5E7EB',
                              borderRadius: 7,
                              padding: '4px 10px',
                              fontSize: 12,
                              fontWeight: 600,
                              color: '#6B7280',
                              cursor: 'pointer',
                            }}
                          >
                            Clear
                          </button>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {syncBtn}
                          <button
                            onClick={openScheduleAll}
                            style={{
                              flex: 1,
                              background: '#CD1B78',
                              color: '#fff',
                              border: 'none',
                              borderRadius: 8,
                              padding: '7px 12px',
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Schedule All
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          background: '#fff',
                          border: '1.5px solid #CD1B78',
                          borderRadius: 10,
                          padding: '10px 16px',
                          marginBottom: 14,
                        }}
                      >
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#CD1B78', flex: 1 }}>
                          {selectedDraftIds.size} post{selectedDraftIds.size > 1 ? 's' : ''} selected
                        </span>
                        {syncBtn}
                        <button
                          onClick={openScheduleAll}
                          style={{
                            background: '#CD1B78',
                            color: '#fff',
                            border: 'none',
                            borderRadius: 8,
                            padding: '6px 16px',
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Schedule All
                        </button>
                        <button
                          onClick={() => setSelectedDraftIds(new Set())}
                          style={{
                            background: 'none',
                            border: '1px solid #E5E7EB',
                            borderRadius: 8,
                            padding: '6px 12px',
                            fontSize: 13,
                            fontWeight: 600,
                            color: '#6B7280',
                            cursor: 'pointer',
                          }}
                        >
                          Clear
                        </button>
                      </div>
                    );
                  })()}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {drafts.map((draft) => {
                    const draftId = draft.draft_id ?? draft.id ?? '';
                    return (
                      <DraftCard
                        key={draftId}
                        draft={draft}
                        onRefresh={fetchDrafts}
                        selectable
                        selected={selectedDraftIds.has(draftId)}
                        onSelectToggle={toggleDraftSelection}
                      />
                    );
                  })}
                </div>
              </>
            )}

            {/* Schedule dialog — one API call per draft, isolated failures */}
            {scheduleAllOpen && (
              <div
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(0,0,0,0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 1300,
                }}
                onClick={() => {
                  if (!scheduleAllLoading) {
                    setScheduleAllOpen(false);
                    setScheduleProgress({});
                    setScheduleUnconnectedIds(new Set());
                  }
                }}
              >
                <div
                  style={{
                    background: '#fff',
                    borderRadius: 16,
                    padding: 28,
                    width: 420,
                    maxWidth: '92vw',
                    boxShadow: '0 8px 40px rgba(0,0,0,0.18)',
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <p style={{ fontSize: 18, fontWeight: 700, color: '#111', margin: '0 0 4px' }}>
                    Schedule {selectedDraftIds.size} post{selectedDraftIds.size !== 1 ? 's' : ''}
                  </p>
                  <p style={{ fontSize: 13, color: '#6B7280', margin: '0 0 16px' }}>
                    Each post is scheduled independently.
                  </p>

                  {/* Per-draft progress rows */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
                    {drafts
                      .filter((d) => {
                        const id = d.draft_id ?? d.id ?? '';
                        return Object.keys(scheduleProgress).length > 0
                          ? id in scheduleProgress
                          : selectedDraftIds.has(id);
                      })
                      .map((d) => {
                        const id = d.draft_id ?? d.id ?? '';
                        const status = scheduleProgress[id]; // null=pending, true=ok, false=fail
                        const isNoConnection = status === false && scheduleUnconnectedIds.has(id);
                        const isIgNoImage =
                          status === false &&
                          !isNoConnection &&
                          d.platform?.toLowerCase() === 'instagram' &&
                          !d.image_url &&
                          !d.has_image;
                        const platformColors: Record<string, string> = {
                          instagram: '#E1306C',
                          facebook: '#1877F2',
                          twitter: '#1DA1F2',
                          linkedin: '#0A66C2',
                        };
                        return (
                          <div
                            key={id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 10,
                              padding: '8px 12px',
                              borderRadius: 8,
                              background: status === false ? '#FEF2F2' : status === true ? '#F0FDF4' : '#F9FAFB',
                              border: `1px solid ${status === false ? '#FECACA' : status === true ? '#BBF7D0' : '#E5E7EB'}`,
                            }}
                          >
                            <span
                              style={{
                                width: 10,
                                height: 10,
                                borderRadius: '50%',
                                flexShrink: 0,
                                background: platformColors[d.platform] ?? '#9CA3AF',
                              }}
                            />
                            <span style={{ fontSize: 13, fontWeight: 600, color: '#374151', flex: 1 }}>
                              {d.platform.charAt(0).toUpperCase() + d.platform.slice(1)}
                            </span>
                            <span
                              style={{
                                fontSize: 12,
                                color: '#6B7280',
                                flex: 2,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {isNoConnection
                                ? 'Account not connected'
                                : isIgNoImage
                                  ? 'Needs an image'
                                  : d.content?.slice(0, 40)}
                              {!isNoConnection && !isIgNoImage && d.content && d.content.length > 40 ? '…' : ''}
                            </span>
                            <span
                              style={{
                                fontSize: 13,
                                fontWeight: 700,
                                flexShrink: 0,
                                color: status === true ? '#16A34A' : status === false ? '#DC2626' : '#9CA3AF',
                              }}
                            >
                              {status === true ? '✓' : status === false ? '✗' : scheduleAllLoading ? '…' : ''}
                            </span>
                          </div>
                        );
                      })}
                  </div>

                  {/* Date picker — hidden once scheduling starts */}
                  {Object.keys(scheduleProgress).length === 0 && (
                    <>
                      <label
                        style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'block', marginBottom: 6 }}
                      >
                        Publish at
                      </label>
                      <input
                        type="datetime-local"
                        value={scheduleAllAt}
                        onChange={(e) => {
                          setScheduleAllAt(e.target.value);
                          // The native picker doesn't close itself once a full
                          // date+time is set, so it sat visually on top of whatever
                          // button sits below it until blurred.
                          if (e.target.value) e.target.blur();
                        }}
                        min={(() => {
                          const d = new Date(Date.now() + 5 * 60 * 1000);
                          const pad = (n: number) => String(n).padStart(2, '0');
                          return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
                        })()}
                        style={{
                          width: '100%',
                          padding: '10px 12px',
                          borderRadius: 8,
                          border: '1.5px solid #E5E7EB',
                          fontSize: 14,
                          marginBottom: 22,
                          boxSizing: 'border-box',
                        }}
                      />
                    </>
                  )}

                  {/* Connect Account prompt — shown after scheduling when some platforms weren't connected */}
                  {scheduleUnconnectedIds.size > 0 &&
                    Object.keys(scheduleProgress).length > 0 &&
                    !scheduleAllLoading && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          padding: '10px 14px',
                          borderRadius: 8,
                          background: '#FEF3C7',
                          border: '1px solid #FDE68A',
                          marginBottom: 14,
                        }}
                      >
                        <span style={{ fontSize: 12.5, color: '#92400E' }}>
                          {scheduleUnconnectedIds.size} platform{scheduleUnconnectedIds.size !== 1 ? 's' : ''} not
                          connected
                        </span>
                        <button
                          onClick={() => {
                            setScheduleAllOpen(false);
                            setScheduleProgress({});
                            setScheduleUnconnectedIds(new Set());
                            router.push('/workspace/?tab=connections');
                          }}
                          style={{
                            padding: '5px 12px',
                            borderRadius: 7,
                            border: 'none',
                            background: '#CD1B78',
                            color: '#fff',
                            fontSize: 12,
                            fontWeight: 700,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                            fontFamily: 'var(--wf)',
                          }}
                        >
                          Connect Account
                        </button>
                      </div>
                    )}

                  <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                    <button
                      onClick={() => {
                        setScheduleAllOpen(false);
                        setScheduleProgress({});
                        setScheduleUnconnectedIds(new Set());
                      }}
                      disabled={scheduleAllLoading}
                      style={{
                        padding: '9px 20px',
                        borderRadius: 8,
                        border: '1.5px solid #E5E7EB',
                        background: '#fff',
                        fontSize: 13,
                        fontWeight: 600,
                        color: '#374151',
                        cursor: scheduleAllLoading ? 'not-allowed' : 'pointer',
                        opacity: scheduleAllLoading ? 0.5 : 1,
                      }}
                    >
                      {Object.values(scheduleProgress).some((v) => v !== null) && !scheduleAllLoading
                        ? 'Close'
                        : 'Cancel'}
                    </button>
                    {Object.keys(scheduleProgress).length === 0 && (
                      <button
                        onClick={handleScheduleAll}
                        disabled={!scheduleAllAt || scheduleAllLoading}
                        style={{
                          padding: '9px 20px',
                          borderRadius: 8,
                          border: 'none',
                          background: !scheduleAllAt || scheduleAllLoading ? '#E5E7EB' : '#CD1B78',
                          color: !scheduleAllAt || scheduleAllLoading ? '#9CA3AF' : '#fff',
                          fontSize: 13,
                          fontWeight: 700,
                          cursor: !scheduleAllAt || scheduleAllLoading ? 'not-allowed' : 'pointer',
                        }}
                      >
                        {scheduleAllLoading ? 'Scheduling…' : 'Confirm Schedule'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {syncImageOpen && (
              <SyncImageDialog
                drafts={drafts}
                selectedIds={selectedDraftIds}
                onClose={() => setSyncImageOpen(false)}
                onDone={(sourceId, targetIds) => {
                  const sourceDraft = drafts.find((d) => (d.draft_id ?? d.id) === sourceId);
                  if (sourceDraft) {
                    if (sourceDraft.post_type === 'carousel' && sourceDraft.slides) {
                      const sourceSlides = sourceDraft.slides;
                      setDrafts((prev) =>
                        prev.map((d) => {
                          if (!targetIds.includes(d.draft_id ?? d.id ?? '')) return d;
                          const targetSlides = d.slides ?? [];
                          if (targetSlides.length !== sourceSlides.length) return d;
                          return {
                            ...d,
                            has_image: true,
                            slides: targetSlides.map((s, i) => ({ ...s, image_url: sourceSlides[i]?.image_url })),
                          };
                        })
                      );
                    } else if (sourceDraft.image_url) {
                      const url = sourceDraft.image_url;
                      setDrafts((prev) =>
                        prev.map((d) =>
                          targetIds.includes(d.draft_id ?? d.id ?? '') ? { ...d, image_url: url, has_image: true } : d
                        )
                      );
                    }
                  }
                  setSyncImageOpen(false);
                  setSelectedDraftIds(new Set());
                  fetchDrafts(true);
                }}
              />
            )}
          </>
        )}

        {activeTab === 'saved' && (
          <>
            {loadingSaved ? (
              <CMSpinner />
            ) : savedDrafts.length === 0 ? (
              <CMEmptyState message="No saved drafts yet. Approve a draft and choose 'Save Draft' to keep it here." />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {savedDrafts.map((draft) => (
                  <DraftCard key={draft.draft_id ?? draft.id} draft={draft} onRefresh={fetchSaved} />
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'scheduled' && (
          <>
            {loadingScheduled ? (
              <CMSpinner />
            ) : scheduledError ? (
              <CMEmptyState message="Couldn't load scheduled posts — tap to retry." retry={fetchScheduled} />
            ) : scheduled.length === 0 ? (
              <CMEmptyState message="No scheduled posts. Approve a draft and choose 'Schedule' to add one." />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {scheduled.map((item) => (
                  <ScheduledCard
                    key={item.draft_id ?? item.id}
                    draft={item}
                    onRefresh={fetchScheduled}
                    onUnscheduled={() => {
                      fetchDrafts();
                      setActiveTab('drafts');
                    }}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'calendar-v2' && <ContentCalendarV2Tab onGenerated={handleGenerated} />}

        {activeTab === 'auto' && (
          <>
            {loadingAuto ? (
              <CMSpinner />
            ) : (
              <AutoGenerateTab
                settings={autoSettings}
                onGenerated={handleGenerated}
                onSettingsChange={fetchAuto}
                onRefreshDrafts={handleRefreshDrafts}
              />
            )}
          </>
        )}
      </div>

      {/* Jane footer bar — classic chrome only. This input never actually sent
          what you typed: it has no value/onChange, and onJane() (bound to
          goWorkspace) takes no message argument — Enter/Send just silently
          drops whatever was typed and jumps to the old chat page instead.
          Harmless as a "jump to Jane" shortcut on the classic tabs, but on a
          dedicated page (Library/Calendar/Auto/Video, each with its own real,
          working Jane chat already in view) it sat there looking like a
          working second input and wasn't one — confirmed as exactly what
          "not responsive" meant on the Video tab specifically. Hidden here
          the same way these pages already get their own compact header
          instead of the classic one, for the same reason. */}
      {!dedicatedPageActive && (
        <div
          style={{
            padding: '10px 24px 14px',
            borderTop: '1px solid #edecea',
            background: '#fff',
            display: 'flex',
            gap: 7,
            alignItems: 'center',
          }}
        >
          <JaneAvatar size={26} />
          <input
            placeholder="Ask Jane about your content..."
            style={{
              flex: 1,
              padding: '9px 13px',
              borderRadius: 9,
              border: '1.5px solid #e5e3df',
              fontSize: 13,
              fontFamily: 'var(--wf)',
              outline: 'none',
              background: '#fafaf8',
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onJane();
            }}
          />
          <button
            onClick={onJane}
            style={{
              width: 32,
              height: 32,
              borderRadius: 7,
              border: 'none',
              background: '#C2185B',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <I n="send" s={13} c="#fff" />
          </button>
        </div>
      )}
    </div>
  );
};

const CMSpinner = () => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '60px 0',
      gap: 12,
    }}
  >
    <div
      style={{
        width: 32,
        height: 32,
        border: '3px solid #f0e6f0',
        borderTop: '3px solid #C2185B',
        borderRadius: '50%',
        animation: 'spin 0.75s linear infinite',
      }}
    />
    <span style={{ fontSize: 12.5, color: '#bbb', fontWeight: 500 }}>Loading…</span>
  </div>
);

const CMEmptyState = ({ message, retry }: { message: string; retry?: () => void }) => (
  <div
    style={{
      border: '2px dashed #e5e3df',
      borderRadius: 14,
      padding: '48px 24px',
      textAlign: 'center',
      background: '#fff',
      margin: '4px 0',
    }}
  >
    <I n="calendar" s={36} c="#d1d5db" />
    <p style={{ fontSize: 13.5, color: '#9ca3af', marginTop: 12 }}>{message}</p>
    {retry && (
      <button
        onClick={retry}
        style={{
          marginTop: 8,
          background: 'none',
          border: 'none',
          color: '#C2185B',
          fontSize: 13,
          cursor: 'pointer',
          textDecoration: 'underline',
          fontFamily: 'var(--wf)',
        }}
      >
        Retry
      </button>
    )}
  </div>
);

/* ── SubPage wrapper ─────────────────────────────────────────────────────── */
const SubPage = ({
  title,
  // Kept in the signature for callers; the shared PageHeader shows a section label instead.
  icon: _icon,
  section,
  desc,
  children,
  onJane,
  isMobile,
  onOpenSectionNav,
}: {
  title: string;
  icon: string;
  /** The menu section above this page (e.g. "Settings"), shown small above the title. */
  section?: string;
  desc: string;
  children: ReactNode;
  onJane: () => void;
  // Mobile has no sidebar — this page's own bold title is the one thing on
  // screen a tap there would obviously land on, so that's where the section
  // switcher (Content Studio / Campaign Manager / Performance / Settings /
  // Connected Accounts) lives now, not a small chip competing with the logo,
  // credits and avatar up in the Topbar. Both optional: desktop passes
  // neither and gets the plain, non-interactive title it always had.
  isMobile?: boolean;
  onOpenSectionNav?: () => void;
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
    <div style={{ padding: '18px 24px 14px', borderBottom: '1px solid #edecea' }}>
      <PageHeader
        section={section}
        title={title}
        description={desc}
        compact={isMobile}
        titleOnClick={isMobile && onOpenSectionNav ? onOpenSectionNav : undefined}
        titleSuffix={isMobile && onOpenSectionNav ? <I n="chevronRight" s={13} c="#C2185B" /> : undefined}
      />
    </div>
    <div style={{ flex: 1, overflowY: 'auto', padding: '18px 24px' }}>{children}</div>
    <div
      style={{
        padding: '10px 24px 14px',
        borderTop: '1px solid #edecea',
        background: '#fff',
        display: 'flex',
        gap: 7,
        alignItems: 'center',
      }}
    >
      <JaneAvatar size={26} />
      <input
        placeholder={`Ask about ${title.toLowerCase()}...`}
        style={{
          flex: 1,
          padding: '9px 13px',
          borderRadius: 9,
          border: '1.5px solid #e5e3df',
          fontSize: 13,
          fontFamily: 'var(--wf)',
          outline: 'none',
          background: '#fafaf8',
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onJane();
        }}
      />
      <button
        onClick={onJane}
        style={{
          width: 32,
          height: 32,
          borderRadius: 7,
          border: 'none',
          background: '#C2185B',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <I n="send" s={13} c="#fff" />
      </button>
    </div>
  </div>
);

/* ── Connections page ───────────────────────────────────────────────────── */
const PLATFORM_ICON: Record<string, ReactNode> = {
  linkedin: <FaLinkedin size={22} color="#0A66C2" />,
  x: <FaXTwitter size={22} color="#000" />,
  whatsapp: <FaWhatsapp size={22} color="#25D366" />,
  facebook: <FaFacebook size={22} color="#1877F2" />,
  facebook_ads: <FaFacebook size={22} color="#1877F2" />,
  google_ads: <FaGoogle size={22} color="#4285F4" />,
  instagram: <FaInstagram size={22} color="#E4405F" />,
  tiktok: <FaTiktok size={22} color="#010101" />,
};

const PLATFORMS = [
  {
    id: 'linkedin',
    label: 'LinkedIn',
    color: '#0A66C2',
    bg: '#E8F1FB',
    flow: 'oauth',
    tooltip: 'Publish directly to your LinkedIn business page and track post performance from within URI Social',
  },
  {
    id: 'x',
    label: 'X (Twitter)',
    color: '#000',
    bg: '#F0F0F0',
    flow: 'oauth',
    comingSoon: true,
    tooltip: 'Coming soon — X integration is in progress',
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    color: '#25D366',
    bg: '#E8F9EF',
    flow: 'phone',
    tooltip:
      'Send content to your WhatsApp Business number so you can broadcast posts directly to your contacts and groups',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    color: '#1877F2',
    bg: '#E7F0FD',
    flow: 'facebook_direct_oauth',
    tooltip: 'Connect your Facebook page to publish posts and pull engagement analytics directly into URI Social',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    color: '#E4405F',
    bg: '#FDE7EC',
    flow: 'instagram_direct',
    tooltip:
      'Connect your Instagram Business account to publish feed posts, carousels, and stories directly from URI Social',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    color: '#010101',
    bg: '#F0F0F0',
    // Outstand is no longer offered for new connections: TikTok connects with TikTok
    // login only ('tiktok_direct_oauth', /connect/tiktok-direct/*, with the
    // pending->finalize step on return). Accounts already connected through Outstand
    // keep posting that way and are labelled "via Outstand" below.
    flow: 'tiktok_direct_oauth',
    tooltip: 'Connect your TikTok account to publish images and videos directly to TikTok.',
  },
  // Ad platforms grouped together at the end (not interleaved with the organic
  // ones above) so the page can show them under their own "Ad Accounts" heading
  // — see the render loop's isAdPlatform check.
  {
    id: 'facebook_ads',
    label: 'Facebook Ads',
    color: '#1877F2',
    bg: '#E7F0FD',
    flow: 'facebook_ads_oauth',
    tooltip:
      "The Facebook Page Jane's ad campaigns actually run from — separate from the Facebook connection above, which is only for organic posts. Requires its own ads-permission grant.",
  },
  {
    id: 'google_ads',
    label: 'Google Ads',
    color: '#4285F4',
    bg: '#E8F0FE',
    flow: 'google_ads_direct',
    tooltip:
      'Where Jane runs your Google ads (Search, Display, YouTube & Discover). Run by URI: nothing to connect, you pay only from your URI wallet. Or use your own Google Ads account: Google bills you for the ad spend and URI charges only its fee.',
  },
];

const ConnectionsPage = ({
  onJane,
  isMobile,
  onOpenSectionNav,
}: {
  onJane: () => void;
  isMobile?: boolean;
  onOpenSectionNav?: () => void;
}) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [statuses, setStatuses] = useState<Record<string, PlatformStatus>>({});
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmText: string;
    run: () => void;
  } | null>(null);
  const [connecting, setConnecting] = useState<string | null>(null);
  // Which platforms' connected-accounts dropdown is expanded (facebook,
  // instagram, tiktok — the platforms that can have more than one page/
  // account connected at once).
  const [expandedAccountLists, setExpandedAccountLists] = useState<Set<string>>(new Set());
  const [waPhone, setWaPhone] = useState('');
  const [waExpanded, setWaExpanded] = useState(false);
  const [waError, setWaError] = useState('');
  // The number Jane's ads route leads to (GET/PUT /jane-ads/whatsapp) — distinct
  // from waPhone above, which is the daily-push notification number. Previously
  // only settable reactively, buried inside a campaign chat prompt when a launch
  // failed asking for it — no page let a brand see or change it proactively.
  const [adsWaNumber, setAdsWaNumber] = useState('');
  const [adsWaInput, setAdsWaInput] = useState('');
  const [adsWaSaving, setAdsWaSaving] = useState(false);
  const [adsWaError, setAdsWaError] = useState('');
  const [adsWaLoaded, setAdsWaLoaded] = useState(false);
  const [liPages, setLiPages] = useState<LinkedInPagesData | null>(null);
  const [liPagesLoading, setLiPagesLoading] = useState(false);
  // Google Ads account-selection panel (needs_account_selection state) — the extra
  // step Meta's ads connection doesn't have: after OAuth, the brand still has to
  // link an existing Google Ads account or create one fresh under URI's MCC.

  // Facebook/Instagram OAuth callback state
  const [phase, setPhase] = useState<'idle' | 'pending' | 'finalizing'>('idle');
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [availablePages, setAvailablePages] = useState<AvailablePage[]>([]);
  const [selectedPageIds, setSelectedPageIds] = useState<string[]>([]);
  const [networkName, setNetworkName] = useState('');
  // Which platform initiated the Outstand connect (used to filter the page picker)
  const [pendingPlatform, setPendingPlatform] = useState<string>('');
  // Set when Meta OAuth rejects or returns empty pages — shows platform-specific fix guide
  const [connectError, setConnectError] = useState<{ platform: string; error: string } | null>(null);

  // Instagram-direct picker — separate from the Outstand pending-connection
  // state above on purpose. The direct-OAuth flow never touches Outstand, so
  // reusing sessionToken/availablePages/phase here would mean threading a
  // second, structurally different data shape through logic (multi-select,
  // auto-pages, network filtering) that's specific to Outstand's picker. A
  // non-null token is what shows this panel.
  const [igPendingToken, setIgPendingToken] = useState<string | null>(null);
  const [igCandidates, setIgCandidates] = useState<
    Array<{ ig_user_id: string; page_name?: string; username?: string; profile_picture_url?: string }>
  >([]);
  const [igPickerLoading, setIgPickerLoading] = useState(false);
  const [igFinalizing, setIgFinalizing] = useState(false);
  const [igSelected, setIgSelected] = useState<Set<string>>(new Set());
  // The same picker also lists Facebook Pages after a Meta login that manages several
  // Pages (candidate.ig_user_id then holds the Page id).
  const [pickerPlatform, setPickerPlatform] = useState<'instagram' | 'facebook'>('instagram');
  // Ads: the Page to run ads from, when the person manages several.
  const [adsPickToken, setAdsPickToken] = useState<string | null>(null);
  const [adsPickPages, setAdsPickPages] = useState<{ id: string; name: string; picture: string }[]>([]);
  const [adsPicking, setAdsPicking] = useState<string | null>(null);

  const WA_CACHE_KEY = 'uri_wa_connection';

  const withTimeout = <T,>(p: Promise<T>, ms = 6000): Promise<T | null> =>
    Promise.race([p.catch(() => null), new Promise<null>((res) => setTimeout(() => res(null), ms))]);

  const saveWaCache = (phone: string) => {
    try {
      userStorage.setItem(WA_CACHE_KEY, JSON.stringify({ linked: true, phone }));
    } catch {
      /* noop */
    }
  };
  const clearWaCache = () => {
    try {
      userStorage.removeItem(WA_CACHE_KEY);
    } catch {
      /* noop */
    }
  };
  const readWaCache = (): PlatformStatus => {
    try {
      const raw = userStorage.getItem(WA_CACHE_KEY);
      if (raw) return JSON.parse(raw) as PlatformStatus;
    } catch {
      /* noop */
    }
    return { linked: false };
  };

  const loadLinkedInPages = async () => {
    setLiPagesLoading(true);
    try {
      const res = await withTimeout(SocialConnectionService.linkedinPages());
      setLiPages(res?.responseData ?? null);
    } catch {
      /* noop */
    } finally {
      setLiPagesLoading(false);
    }
  };

  // Spinner on the first load only. Every later refresh (after connecting,
  // choosing an option, saving a number...) updates the cards in place —
  // swapping the whole list for a spinner on each click read as a page reload.
  const statusesLoadedRef = useRef(false);
  // After a Facebook/Instagram connect: ask Meta to start delivering the Page's messages and,
  // when it refuses, say why and what to do — a connection that looks fine but receives
  // nothing is the worst outcome.
  const warnIfInboxBlocked = () => {
    InboxService.resubscribeChannels()
      .then((res) => {
        const issue = res.subscriptions.find((s) => !s.subscribed)?.issue;
        if (issue)
          ToastService.showToast(
            `Connected, but the inbox won't receive messages yet. ${issue.message}`,
            ToastTypeEnum.Warning
          );
      })
      .catch(() => undefined);
  };

  const finalizeAdsPage = (fbPageId: string, pageName: string) =>
    SocialAccountService.finalizeFacebookAds(fbPageId)
      .then((res) => {
        if (res.status) {
          ToastService.showToast(`${pageName} connected for ads!`, ToastTypeEnum.Success);
          posthog.capture('social_account_connected', { platform: 'facebook_ads', page_name: pageName });
          loadStatuses();
        } else {
          ToastService.showToast('Facebook ads connection failed. Please try again.', ToastTypeEnum.Error);
        }
      })
      .catch(() => ToastService.showToast('Facebook ads connection failed. Please try again.', ToastTypeEnum.Error));

  const pickAdsPage = async (pageId: string) => {
    if (!adsPickToken) return;
    setAdsPicking(pageId);
    try {
      const chosen = await SocialAccountService.pickFacebookAdsPage(adsPickToken, pageId);
      setAdsPickToken(null);
      setAdsPickPages([]);
      await finalizeAdsPage(chosen.fb_page_id, chosen.page_name);
    } catch {
      ToastService.showToast('That Page couldn\u2019t be connected. Please try again.', ToastTypeEnum.Error);
    } finally {
      setAdsPicking(null);
    }
  };

  // Connecting an account from brand setup: once it's connected (or the owner backed out), send them
  // straight back to the setup step they were on, which then reads the account — instead of
  // leaving them here on Connected Accounts having lost their place.
  const handBackToSetup = (platform: string, ok = true) => {
    if (typeof window === 'undefined') return false;
    let back: { source?: string; at?: number } | null = null;
    try {
      back = JSON.parse(localStorage.getItem(SETUP_RETURN_KEY) || 'null');
    } catch {
      back = null;
    }
    localStorage.removeItem(SETUP_RETURN_KEY);
    if (!back?.at || Date.now() - back.at > 30 * 60 * 1000) return false;
    const which = platform || back.source || '';
    window.location.replace(`/social-media/brand-setup/?${ok ? 'read' : 'connect_failed'}=${encodeURIComponent(which)}`);
    return true;
  };

  const loadStatuses = async () => {
    if (!statusesLoadedRef.current) setLoading(true);
    try {
      const [li, x, wa, fbIg, fbAds, gAds] = await Promise.all([
        withTimeout(SocialConnectionService.linkedinStatus()),
        withTimeout(SocialConnectionService.xStatus()),
        withTimeout(SocialConnectionService.whatsappStatus()),
        withTimeout(loadConnections({ force: true })),
        withTimeout(CampaignService.getMetaConnectionStatus()),
        withTimeout(CampaignService.getGoogleConnectionStatus()),
      ]);
      const next: Record<string, PlatformStatus> = {};
      if (fbAds) {
        // "linked" here means an ads-scoped Page connection actually exists — not
        // necessarily fully READY (e.g. ads_no_whatsapp/expired still show the Page
        // name, just with their own state reason below).
        next.facebook_ads = {
          linked: !['none', 'content_only'].includes(fbAds.state),
          account_name: fbAds.page_name || undefined,
          meta_connection_state: fbAds.state,
        };
      }
      if (gAds) {
        // Same "linked = anything beyond nothing at all" convention as facebook_ads —
        // the card's own state-specific subtext (see the render below) carries the
        // detail for every state short of fully ready.
        // Two ways to run Google ads: by URI (nothing to connect) or in the brand's
        // own account. "Linked" means the chosen way is ready.
        const googleMode = gAds.mode === 'own' ? 'own' : 'uri';
        next.google_ads = {
          linked: googleMode === 'uri' ? !!gAds.uri_managed : gAds.state !== 'none',
          account_name:
            googleMode === 'uri' ? (gAds.uri_managed ? 'Run by URI' : undefined) : gAds.account_name || undefined,
          google_mode: googleMode,
          google_uri_managed: !!gAds.uri_managed,
          google_connection_state: gAds.state,
          google_customer_id: gAds.customer_id || undefined,
          google_whatsapp_number: gAds.whatsapp_number || undefined,
          google_can_create_account: gAds.can_create_account,
          google_manager_id: gAds.manager_customer_id || undefined,
          google_link_detail: gAds.detail || undefined,
          google_created_by_uri: !!gAds.created_by_uri,
          google_currency: gAds.currency_code || undefined,
          google_signin_verified: gAds.signin_verified,
          google_finishing: !!gAds.finishing,
        };
      }
      next.linkedin = li?.responseData ?? { linked: false };
      if (next.linkedin.linked) loadLinkedInPages();
      next.x = x?.responseData ?? { linked: false };
      const waFromApi = wa?.responseData;
      if (waFromApi) {
        next.whatsapp = waFromApi;
        if (waFromApi.linked && waFromApi.phone) saveWaCache(waFromApi.phone);
        if (!waFromApi.linked) clearWaCache();
      } else {
        next.whatsapp = readWaCache();
      }
      if (fbIg?.responseData) {
        const conns = fbIg.responseData.connections ?? {};
        const fbConn = conns.facebook?.[0];
        const igConn = conns.instagram?.[0];
        const ttConn = conns.tiktok?.[0];
        // accounts carries the FULL list — previously only conns.<platform>[0]
        // was ever read, so a second connected page for the same platform was
        // invisible and unreachable (no way to see it, let alone disconnect
        // it). The single fields below still mirror accounts[0] for anything
        // that only needs "is something connected" rather than the full list.
        next.facebook = {
          linked: !!conns.facebook?.length,
          account_name: fbConn?.account_name || fbConn?.page_name || fbConn?.username,
          outstand_account_id: fbConn?.outstand_account_id,
          connected_via: fbConn?.connected_via,
          accounts: conns.facebook ?? [],
        };
        next.instagram = {
          linked: !!conns.instagram?.length,
          account_name: igConn?.account_name || igConn?.page_name || igConn?.username,
          outstand_account_id: igConn?.outstand_account_id,
          ig_user_id: igConn?.ig_user_id,
          connected_via: igConn?.connected_via,
          accounts: conns.instagram ?? [],
        };
        next.tiktok = {
          linked: !!conns.tiktok?.length,
          account_name: ttConn?.account_name || ttConn?.username,
          outstand_account_id: ttConn?.outstand_account_id,
          connected_via: ttConn?.connected_via,
          accounts: conns.tiktok ?? [],
        };
      } else {
        next.facebook = { linked: false };
        next.instagram = { linked: false };
        next.tiktok = { linked: false };
      }
      setStatuses(next);
      statusesLoadedRef.current = true;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatuses();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A connect can be finished in another browser (Facebook's own, after its sign-in handed
  // off to the Facebook app — see /connect/finish). Coming back to Connected Accounts after
  // a while away, show what's connected now.
  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
      } else if (hiddenAt && Date.now() - hiddenAt > 5000) {
        hiddenAt = 0;
        EventBus.emit(EVENTS.CONNECTIONS_CHANGED);
        loadStatuses();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // This page's own sub-nav ("Social Accounts"/"Ad Accounts") and Campaign
  // Manager's "Ad Accounts" entry both land here with ?anchor=social|ads —
  // without this, they'd all just open this whole organic+ads connections
  // page at its first card (LinkedIn) regardless of which group was meant.
  // Waits for loading to clear so the section it's scrolling to actually
  // exists on the page yet.
  useEffect(() => {
    if (loading) return;
    const anchor = searchParams?.get('anchor');
    if (anchor !== 'social' && anchor !== 'ads') return;
    scrollToAndFlash(document.getElementById(anchor === 'ads' ? 'connections-section-ads' : 'connections-section-social'));
  }, [loading, searchParams]);

  useEffect(() => {
    CampaignService.getWhatsapp().then((number) => {
      setAdsWaNumber(number);
      setAdsWaInput(number);
      setAdsWaLoaded(true);
    });
  }, []);

  const saveAdsWhatsapp = async () => {
    const clean = adsWaInput.trim();
    if (!clean || adsWaSaving) return;
    setAdsWaSaving(true);
    setAdsWaError('');
    try {
      const saved = await CampaignService.setWhatsapp(clean);
      setAdsWaNumber(saved);
      setAdsWaInput(saved);
      ToastService.showToast('WhatsApp number updated — new ads will route here.', ToastTypeEnum.Success);
    } catch (e) {
      const msg =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "That number didn't save — please try again.";
      setAdsWaError(msg);
    } finally {
      setAdsWaSaving(false);
    }
  };

  // Handle OAuth callback params (after Facebook/Instagram OAuth redirect back here)
  useEffect(() => {
    // A connect started from Messaging comes back to ?tab=messages, and Messaging finishes it itself
    // (InboxConnectionsPage). Handling it here as well raced that page: this moved the person to
    // Connected Accounts and opened a second account picker there, the inbox moved them back, and
    // the picker they needed was never on screen, so the Instagram account never connected.
    if (searchParams.get('tab') === 'messages') return;
    const connected = searchParams.get('connected');
    const token = searchParams.get('sessionToken');
    if (connected === 'instagram_direct') {
      const igUserId = searchParams.get('ig_user_id') ?? '';
      const igUsername = searchParams.get('username') ?? 'Instagram';
      router.replace('/workspace/?tab=connections');
      if (igUserId) {
        SocialAccountService.finalizeInstagramDirect(igUserId)
          .then((res) => {
            if (res.status) {
              ToastService.showToast(
                `Instagram @${igUsername} connected! Want a different one? Tap Connect again and choose \u201cEdit access\u201d on Facebook\u2019s screen.`,
                ToastTypeEnum.Success
              );
              posthog.capture('social_account_connected', { platform: 'instagram', username: igUsername });
              try {
                sessionStorage.removeItem('social_connections_cache');
              } catch {
                /* noop */
              }
              loadStatuses();
              warnIfInboxBlocked();
              handBackToSetup('instagram');
            } else {
              ToastService.showToast('Instagram connection failed. Please try again.', ToastTypeEnum.Error);
            }
          })
          .catch(() => ToastService.showToast('Instagram connection failed. Please try again.', ToastTypeEnum.Error));
      }
    } else if (connected === 'instagram_pending') {
      // More than one Facebook Page had a linked Instagram Business Account —
      // let the user pick which one instead of silently connecting whichever
      // came first.
      const igToken = searchParams.get('token');
      router.replace('/workspace/?tab=connections');
      if (igToken) {
        setPickerPlatform('instagram');
        setIgPendingToken(igToken);
        setIgPickerLoading(true);
        SocialMediaAgentService.getInstagramDirectPending(igToken)
          .then((res) => {
            if (res.status && res.responseData) {
              const candidates = res.responseData.candidates ?? [];
              setIgCandidates(candidates);
              setIgSelected(new Set(candidates.map((c) => c.ig_user_id)));
            } else {
              ToastService.showToast(
                res.responseMessage || 'Could not load Instagram accounts. Please try again.',
                ToastTypeEnum.Error
              );
              setIgPendingToken(null);
            }
          })
          .catch(() => {
            ToastService.showToast('Could not load Instagram accounts. Please try again.', ToastTypeEnum.Error);
            setIgPendingToken(null);
          })
          .finally(() => setIgPickerLoading(false));
      }
    } else if (connected === 'facebook_pending') {
      // The Meta login manages several Pages — let the owner choose which to connect.
      const fbToken = searchParams.get('token');
      router.replace('/workspace/?tab=connections');
      if (fbToken) {
        setPickerPlatform('facebook');
        setIgPendingToken(fbToken);
        setIgPickerLoading(true);
        SocialMediaAgentService.getFacebookDirectPending(fbToken)
          .then((res) => {
            if (res.status && res.responseData) {
              const candidates = (res.responseData.pages ?? []).map((p) => ({
                ig_user_id: p.page_id,
                page_name: p.page_name,
                profile_picture_url: p.profile_picture_url,
              }));
              setIgCandidates(candidates);
              setIgSelected(new Set());
            } else {
              ToastService.showToast(
                res.responseMessage || 'Could not load your Facebook Pages. Please try again.',
                ToastTypeEnum.Error
              );
              setIgPendingToken(null);
            }
          })
          .catch(() => {
            ToastService.showToast('Could not load your Facebook Pages. Please try again.', ToastTypeEnum.Error);
            setIgPendingToken(null);
          })
          .finally(() => setIgPickerLoading(false));
      }
    } else if (connected === 'facebook_direct') {
      const fbPageId = searchParams.get('fb_page_id') ?? '';
      const pageName = searchParams.get('page_name') ?? 'Facebook Page';
      router.replace('/workspace/?tab=connections');
      if (fbPageId) {
        SocialAccountService.finalizeFacebookDirect(fbPageId)
          .then((res) => {
            if (res.status) {
              ToastService.showToast(
                `${pageName} connected! Want a different one? Tap Connect again and choose \u201cEdit access\u201d on Facebook\u2019s screen.`,
                ToastTypeEnum.Success
              );
              posthog.capture('social_account_connected', { platform: 'facebook', page_name: pageName });
              loadStatuses();
              warnIfInboxBlocked();
              handBackToSetup('facebook');
            } else {
              ToastService.showToast('Facebook connection failed. Please try again.', ToastTypeEnum.Error);
            }
          })
          .catch(() => ToastService.showToast('Facebook connection failed. Please try again.', ToastTypeEnum.Error));
      }
    } else if (connected === 'tiktok_direct') {
      const ttOpenId = searchParams.get('tt_open_id') ?? '';
      const accountName = searchParams.get('account_name')
        ? decodeURIComponent(searchParams.get('account_name')!)
        : 'TikTok';
      router.replace('/workspace/?tab=connections');
      if (ttOpenId) {
        SocialAccountService.finalizeTikTokDirect(ttOpenId)
          .then((res) => {
            if (res.status) {
              ToastService.showToast(`${accountName} connected!`, ToastTypeEnum.Success);
              posthog.capture('social_account_connected', { platform: 'tiktok', account_name: accountName });
              try {
                sessionStorage.removeItem('social_connections_cache');
              } catch {
                /* noop */
              }
              loadStatuses();
            } else {
              ToastService.showToast('TikTok connection failed. Please try again.', ToastTypeEnum.Error);
            }
          })
          .catch(() => ToastService.showToast('TikTok connection failed. Please try again.', ToastTypeEnum.Error));
      }
    } else if (connected === 'facebook_ads_pick') {
      // Signed in for ads with several Pages: choose which one ads run from.
      const token = searchParams.get('token') ?? '';
      router.replace('/workspace/?tab=connections');
      if (token) {
        setAdsPickToken(token);
        SocialAccountService.facebookAdsPages(token)
          .then(setAdsPickPages)
          .catch(() => {
            setAdsPickToken(null);
            ToastService.showToast('That Facebook sign-in has expired. Please connect again.', ToastTypeEnum.Error);
          });
      }
    } else if (connected === 'facebook_ads') {
      // Ads-scoped grant (Per-Brand Page Connection plan) — separate from facebook_direct
      // above; this is what Jane's campaigns require to launch from the brand's own Page.
      const fbPageId = searchParams.get('fb_page_id') ?? '';
      const pageName = searchParams.get('page_name') ?? 'Facebook Page';
      router.replace('/workspace/?tab=connections');
      if (fbPageId) finalizeAdsPage(fbPageId, pageName);
    } else if (connected === 'direct') {
      // Outstand's "direct" callback shape — account_id/username/network
      // returned immediately (TikTok, X), no session-token page-selection
      // step. Previously unhandled here entirely, so the connection never
      // got saved until someone tried to publish.
      const accountId = searchParams.get('account_id') ?? '';
      const network = searchParams.get('network') ?? '';
      const username = searchParams.get('username') ?? '';
      const networkUniqueId = searchParams.get('network_unique_id') ?? '';
      router.replace('/workspace/?tab=connections');
      if (accountId && network) {
        SocialAccountService.finalizeOutstandDirect(accountId, network, username, networkUniqueId)
          .then((res) => {
            if (res.status) {
              ToastService.showToast(`${username || network} connected!`, ToastTypeEnum.Success);
              posthog.capture('social_account_connected', { platform: network, username });
              try {
                sessionStorage.removeItem('social_connections_cache');
              } catch {
                /* noop */
              }
              loadStatuses();
            } else {
              ToastService.showToast(`${network} connection failed. Please try again.`, ToastTypeEnum.Error);
            }
          })
          .catch(() => ToastService.showToast(`${network} connection failed. Please try again.`, ToastTypeEnum.Error));
      }
    } else if (connected === 'pending' && token) {
      setSessionToken(token);
      setPhase('pending');
      const storedPlatform = localStorage.getItem('outstand_connect_platform') ?? '';
      if (storedPlatform) {
        setPendingPlatform(storedPlatform);
        localStorage.removeItem('outstand_connect_platform');
      }
      router.replace('/workspace/?tab=connections');
      SocialAccountService.getPendingConnection(token)
        .then((res) => {
          if (res.status && res.responseData) {
            setAvailablePages(res.responseData.available_pages ?? []);
            setNetworkName(res.responseData.network ?? '');
          }
        })
        .catch(() => {
          ToastService.showToast('Could not load accounts. Please try again.', ToastTypeEnum.Error);
          setPhase('idle');
        });
    } else if (connected === 'true') {
      const platform = searchParams.get('platform') ?? '';
      const username = searchParams.get('username') ? decodeURIComponent(searchParams.get('username')!) : platform;
      router.replace('/workspace/?tab=connections');
      if (platform) {
        ToastService.showToast(`${username} connected successfully!`, ToastTypeEnum.Success);
        posthog.capture('social_account_connected', { platform, username });
        try {
          sessionStorage.removeItem('social_connections_cache');
        } catch {
          /* noop */
        }
        loadStatuses();
        if (platform === 'facebook' || platform === 'instagram') warnIfInboxBlocked();
      }
      // If this page is running inside a popup, close it so the opener's polling timer fires
      if (typeof window !== 'undefined' && window.opener) window.close();
    } else if (connected === 'false') {
      const err = searchParams.get('error') ?? '';
      const storedPlatform = localStorage.getItem('outstand_connect_platform') ?? '';
      localStorage.removeItem('outstand_connect_platform');
      if (handBackToSetup(storedPlatform, false)) return;
      setConnectError({ platform: storedPlatform, error: err });
      router.replace('/workspace/?tab=connections');
      if (typeof window !== 'undefined' && window.opener) window.close();
    }
  }, [searchParams]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFinalize = async () => {
    if (!sessionToken || selectedPageIds.length === 0) return;
    setPhase('finalizing');
    try {
      const res = await SocialAccountService.finalizeConnection(sessionToken, selectedPageIds);
      if (res.status) {
        const names = (res.responseData?.accounts_connected ?? []).map((a) => a.account_name || a.username).join(', ');
        ToastService.showToast(`Connected: ${names}`, ToastTypeEnum.Success);
        setPhase('idle');
        setSessionToken(null);
        setAvailablePages([]);
        setSelectedPageIds([]);
        setPendingPlatform('');
        // Bust DraftCard's cached connected_platforms so it reflects the new connection immediately.
        try {
          sessionStorage.removeItem('social_connections_cache');
        } catch {
          /* noop */
        }
        loadStatuses();
      } else {
        ToastService.showToast('Finalization failed. Please try again.', ToastTypeEnum.Error);
        setPhase('pending');
      }
    } catch {
      ToastService.showToast('Finalization failed. Please try again.', ToastTypeEnum.Error);
      setPhase('pending');
    }
  };

  const handleFinalizeInstagramPending = async () => {
    if (!igPendingToken || igSelected.size === 0) return;
    setIgFinalizing(true);
    try {
      const ids = Array.from(igSelected);
      const isFb = pickerPlatform === 'facebook';
      const res = isFb
        ? await SocialMediaAgentService.finalizeFacebookDirectPending(igPendingToken, ids)
        : await SocialMediaAgentService.finalizeInstagramDirectPending(igPendingToken, ids);
      if (res.status) {
        const count = res.responseData?.total ?? ids.length;
        ToastService.showToast(
          isFb
            ? count > 1
              ? `${count} Facebook Pages connected!`
              : 'Facebook Page connected!'
            : count > 1
              ? `${count} Instagram accounts connected!`
              : 'Instagram account connected!',
          ToastTypeEnum.Success
        );
        posthog.capture('social_account_connected', { platform: isFb ? 'facebook' : 'instagram', count });
        setIgPendingToken(null);
        setIgCandidates([]);
        setIgSelected(new Set());
        try {
          sessionStorage.removeItem('social_connections_cache');
        } catch {
          /* noop */
        }
        loadStatuses();
        warnIfInboxBlocked();
        handBackToSetup(isFb ? 'facebook' : 'instagram');
      } else {
        ToastService.showToast(
          res.responseMessage || 'Could not connect those accounts. Please try again.',
          ToastTypeEnum.Error
        );
      }
    } catch {
      ToastService.showToast('Could not connect those accounts. Please try again.', ToastTypeEnum.Error);
    } finally {
      setIgFinalizing(false);
    }
  };

  const openOAuthPopup = (authUrl: string, onClose: () => void) => {
    const popup = window.open(authUrl, 'uri-oauth', 'width=620,height=700,left=200,top=80');
    if (!popup || popup.closed || typeof popup.closed === 'undefined') {
      // Popup was blocked — fall back to full-page redirect
      window.location.href = authUrl;
      return;
    }
    const timer = setInterval(() => {
      if (popup.closed) {
        clearInterval(timer);
        onClose();
      }
    }, 800);
  };

  // A full-page redirect (window.location.href = ...) either unloads this
  // page — in which case no JS here ever runs again — or it silently fails
  // to navigate at all (blocked by the browser, a content filter, or the
  // destination host being unreachable from this network), in which case
  // this component is still mounted and nothing ever tells the user why.
  // Live-reported: exactly this — click Connect, "it bounces back without
  // any action... or even showing an error at all". There's no event for
  // "navigation didn't happen"; the only signal is time passing while we're
  // still here. If we're still here after a few seconds, say so instead of
  // leaving the user staring at a stuck "Connecting…" state forever.
  const redirectOrWarn = (url: string, platformId: string) => {
    const stuckTimer = setTimeout(() => {
      setConnecting((current) => (current === platformId ? null : current));
      ToastService.showToast(
        "Couldn't open the connection page — check your network connection (or a content/ad blocker) and try again.",
        ToastTypeEnum.Error
      );
    }, 6000);
    // Cleared automatically on real navigation since the whole page (and
    // this timer with it) goes away; this is just a safety net for the
    // case where it doesn't.
    window.addEventListener('pagehide', () => clearTimeout(stuckTimer), { once: true });
    // On Android the connect link can open as a fresh browser tab (see keepInBrowser), which
    // hides this one without unloading it — that is the link working, not a stuck navigation.
    const onHidden = () => {
      if (document.visibilityState !== 'hidden') return;
      clearTimeout(stuckTimer);
      setConnecting((current) => (current === platformId ? null : current));
      document.removeEventListener('visibilitychange', onHidden);
    };
    document.addEventListener('visibilitychange', onHidden);
    window.location.href = url;
  };

  const handleConnect = async (id: string, flow: string) => {
    if (flow === 'outstand_oauth') {
      setConnecting(id);
      try {
        const res = await SocialAccountService.initiateConnection([id], 'settings');
        const authUrl = res.responseData?.auth_urls?.[id];
        if (res.status && authUrl) {
          localStorage.setItem('outstand_connect_source', 'settings');
          localStorage.setItem('outstand_connect_platform', id); // track which platform initiated
          redirectOrWarn(authUrl, id);
          return;
        }
        ToastService.showToast('Could not start connection. Please try again.', ToastTypeEnum.Error);
      } catch {
        ToastService.showToast('Connection failed. Please try again.', ToastTypeEnum.Error);
      } finally {
        setConnecting(null);
      }
      return;
    }
    if (flow === 'instagram_direct') {
      setConnecting(id);
      // Recorded so the connected=false error-redirect handler (see the
      // useEffect above) knows to show Instagram's specific fix guide rather
      // than the generic fallback — the outstand_oauth branch already does
      // this for its own flows, this path just never had.
      localStorage.setItem('outstand_connect_platform', id);
      // Redirect to the Meta/Facebook Login flow for Instagram Business Account connection
      redirectOrWarn(await metaConnectUrl('instagram', 'settings'), id);
      return;
    }
    if (flow === 'facebook_direct_oauth') {
      setConnecting(id);
      // Meta's own sign-in, through URI's app: the Page is connected directly and its posts go
      // straight to Facebook. Meta returns here (?connected=facebook_direct) and the effect above
      // finishes the connection.
      localStorage.setItem('outstand_connect_platform', id);
      window.location.href = await metaConnectUrl('facebook', 'settings');
      return;
    }
    if (flow === 'tiktok_direct_oauth') {
      setConnecting(id);
      // Direct TikTok Login Kit flow (FILE_UPLOAD posting, bypasses Outstand) —
      // same full-page redirect shape as Instagram/Facebook direct above.
      const apiBase = process.env.NEXT_PUBLIC_URI_API_BASE_URL?.replace(/\/$/, '') ?? '';
      window.location.href = `${apiBase}/social-media/connect/tiktok-direct/initiate?source=settings`;
      return;
    }
    if (flow === 'facebook_ads_oauth') {
      setConnecting(id);
      // Ads-scoped grant (Per-Brand Page Connection plan) — separate from the
      // organic Facebook connection above; requesting ads_management etc.
      const apiBase = process.env.NEXT_PUBLIC_URI_API_BASE_URL?.replace(/\/$/, '') ?? '';
      window.location.href = keepInBrowser(`${apiBase}/social-media/connect/facebook-ads/initiate?source=settings`);
      return;
    }
    if (flow === 'google_ads_direct') {
      const googleSigninVerified = statuses.google_ads?.google_signin_verified === true;
      setConnecting(id);
      // No OAuth redirect: Google Ads API calls authenticate as URI's own admin
      // identity, never the brand's own Google login (Google's agency/MCC model —
      // see the backend's google_ads_connection.py module docstring), so there's
      // nothing for the brand to personally authorize. Synchronous call straight
      // to the account-selection state.
      // One click: straight to Google sign-in, where they pick their Ads account by
      // name. If that can't open, fall back to the panel below (enter a Customer ID).
      try {
        if (googleSigninVerified && (await continueWithGoogle())) return;
        await CampaignService.connectGoogleAds();
        await loadStatuses();
      } catch {
        ToastService.showToast('Could not connect Google Ads. Please try again.', ToastTypeEnum.Error);
      } finally {
        setConnecting(null);
      }
      return;
    }
    if (flow === 'phone') {
      setWaExpanded(true);
      return;
    }
    setConnecting(id);
    try {
      localStorage.setItem('uri_oauth_connect_source', 'workspace');
      const res =
        id === 'linkedin' ? await SocialConnectionService.linkedinConnect() : await SocialConnectionService.xConnect();
      if (res.status && res.responseData?.auth_url) {
        openOAuthPopup(res.responseData.auth_url, () => {
          setConnecting(null);
          loadStatuses();
        });
        return; // connecting state cleared inside onClose callback
      }
    } catch {
      /* fall through */
    }
    setConnecting(null);
  };

  const handleWhatsappSubmit = async () => {
    if (!waPhone.trim()) return;
    setWaError('');
    setConnecting('whatsapp');
    try {
      const res = await SocialConnectionService.whatsappConnect(waPhone.trim());
      const detail = (res as unknown as { detail?: string }).detail;
      if (res.status) {
        const phone = res.responseData?.phone ?? waPhone.trim();
        saveWaCache(phone);
        setWaExpanded(false);
        setWaPhone('');
        setStatuses((prev) => ({ ...prev, whatsapp: { linked: true, phone } }));
      } else if (
        detail?.toLowerCase().includes('already linked') ||
        detail?.toLowerCase().includes('already connected')
      ) {
        saveWaCache(waPhone.trim());
        setWaExpanded(false);
        setWaPhone('');
        setStatuses((prev) => ({ ...prev, whatsapp: { linked: true, phone: waPhone.trim() } }));
      } else {
        setWaError(detail || res.responseMessage || 'Failed to connect. Please try again.');
      }
    } catch (err) {
      // err is the AxiosResponse when the HTTP layer rejects (4xx/5xx)
      const errData = (err as { data?: { detail?: string; responseMessage?: string } } | null)?.data;
      const errDetail = errData?.detail ?? errData?.responseMessage ?? '';
      const lower = errDetail.toLowerCase();
      if (lower.includes('already linked') || lower.includes('already connected') || lower.includes('already in use')) {
        // Treat as a successful connection — number was already registered
        saveWaCache(waPhone.trim());
        setWaExpanded(false);
        setWaPhone('');
        setStatuses((prev) => ({ ...prev, whatsapp: { linked: true, phone: waPhone.trim() } }));
      } else if (lower.includes('invalid') || lower.includes('not a valid') || lower.includes('format')) {
        setWaError('Invalid phone number. Use international format, e.g. +2348012345678.');
      } else if (errDetail) {
        setWaError(errDetail);
      } else {
        setWaError('Could not connect. Check the number and try again.');
      }
    } finally {
      setConnecting(null);
    }
  };

  const handleDisconnect = async (id: string) => {
    setDisconnecting(id);
    try {
      if (id === 'linkedin') {
        await SocialConnectionService.linkedinDisconnect();
        setLiPages(null);
      } else if (id === 'x') {
        await SocialConnectionService.xDisconnect();
      } else if (id === 'whatsapp') {
        await SocialConnectionService.whatsappDisconnect();
      }
      // facebook/instagram/tiktok no longer disconnect from here — they can
      // have more than one connected page/account, so they go through the
      // per-account dropdown (handleDisconnectAccount) or "Disconnect All"
      // (handleDisconnectAllPlatform) below instead.
      try {
        sessionStorage.removeItem('social_connections_cache');
      } catch {
        /* noop */
      }
      await loadStatuses();
      ToastService.showToast('Account disconnected.', ToastTypeEnum.Success);
    } catch {
      ToastService.showToast('Could not disconnect. Please try again.', ToastTypeEnum.Error);
      await loadStatuses();
    } finally {
      setDisconnecting(null);
    }
  };

  // Disconnects ONE specific page/account for a platform that can have more
  // than one connected at a time (Facebook, Instagram, TikTok) — used by each
  // row inside that platform's "connected accounts" dropdown. Previously the
  // single Disconnect button could only ever target statuses[id]'s one
  // account, so a second connected page for the same platform had no way to
  // be reached at all — this is the fix for that.
  const handleDisconnectAccount = async (platform: string, account: ConnectedAccountEntry) => {
    const disconnectKey = `${platform}:${account.outstand_account_id || account.id}`;
    setDisconnecting(disconnectKey);
    try {
      if (account.connected_via?.startsWith('facebook_direct')) {
        const res = await SocialMediaAgentService.disconnectFacebookDirect();
        if (!res.status) throw new Error(res.responseMessage || 'Disconnect failed');
      } else if (account.connected_via?.startsWith('tiktok_direct')) {
        const res = await SocialMediaAgentService.disconnectTikTokDirect();
        if (!res.status) throw new Error(res.responseMessage || 'Disconnect failed');
      } else if (platform === 'instagram' && account.connected_via?.startsWith('instagram_direct')) {
        const igId = account.id || account.outstand_account_id;
        if (!igId) throw new Error('Missing account id');
        await SocialMediaAgentService.disconnectInstagramDirect(igId);
      } else if (account.outstand_account_id) {
        const res = await SocialMediaAgentService.disconnectPlatform(account.outstand_account_id);
        if (!res.status) throw new Error(res.responseMessage || 'Disconnect failed');
      } else {
        throw new Error('Could not identify this account to disconnect');
      }
      try {
        sessionStorage.removeItem('social_connections_cache');
      } catch {
        /* noop */
      }
      await loadStatuses();
      ToastService.showToast(
        `${account.account_name || account.username || 'Account'} disconnected.`,
        ToastTypeEnum.Success
      );
    } catch {
      ToastService.showToast('Could not disconnect. Please try again.', ToastTypeEnum.Error);
      await loadStatuses();
    } finally {
      setDisconnecting(null);
    }
  };

  // "Disconnect All" — the main row's button once at least one page/account is
  // connected. One backend call handles every connected account for this
  // platform (Outstand-managed and direct-OAuth alike), rather than looping
  // individual disconnect calls client-side.
  const handleDisconnectAllPlatform = async (platform: string) => {
    setDisconnecting(`${platform}:all`);
    try {
      const res = await SocialMediaAgentService.disconnectAllForPlatform(platform);
      if (!res.status) throw new Error(res.responseMessage || 'Disconnect failed');
      try {
        sessionStorage.removeItem('social_connections_cache');
      } catch {
        /* noop */
      }
      await loadStatuses();
      ToastService.showToast('All accounts disconnected.', ToastTypeEnum.Success);
    } catch {
      ToastService.showToast('Could not disconnect. Please try again.', ToastTypeEnum.Error);
      await loadStatuses();
    } finally {
      setDisconnecting(null);
    }
  };

  if (phase === 'finalizing') {
    return (
      <SubPage
        title="Connected Accounts"
        icon="share"
        desc="Manage your social media platform connections"
        onJane={onJane}
        isMobile={isMobile}
        onOpenSectionNav={onOpenSectionNav}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '40px 0', gap: 14 }}>
          <div
            style={{
              width: 32,
              height: 32,
              border: '3px solid #edecea',
              borderTopColor: '#C2185B',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
            }}
          />
          <div style={{ fontSize: 13.5, fontWeight: 600, color: '#374151' }}>Connecting your accounts...</div>
        </div>
      </SubPage>
    );
  }

  return (
    <SubPage
      title="Connected Accounts"
      icon="share"
      desc="Manage your social media platform connections"
      onJane={onJane}
      isMobile={isMobile}
      onOpenSectionNav={onOpenSectionNav}
    >
      {/* Facebook page selection after OAuth callback */}
      {adsPickToken && (
        <div
          style={{
            background: '#F9FAFB',
            border: '1.5px solid #E0DEF7',
            borderRadius: 14,
            padding: '20px 18px',
            marginBottom: 16,
          }}
        >
          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#111', marginBottom: 6 }}>
            Which Facebook Page should your ads run from?
          </div>
          <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 14 }}>
            You manage more than one Page. Your ads will show this Page&rsquo;s name and picture.
          </div>
          {adsPickPages.length === 0 ? (
            <div style={{ fontSize: 12.5, color: '#9CA3AF' }}>Loading your Pages...</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {adsPickPages.map((pg) => (
                <button
                  key={pg.id}
                  type="button"
                  disabled={!!adsPicking}
                  onClick={() => pickAdsPage(pg.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '11px 14px',
                    borderRadius: 10,
                    border: `2px solid ${adsPicking === pg.id ? '#C2185B' : '#edecea'}`,
                    background: '#fff',
                    cursor: adsPicking ? 'not-allowed' : 'pointer',
                    opacity: adsPicking && adsPicking !== pg.id ? 0.6 : 1,
                    textAlign: 'left',
                    fontFamily: 'inherit',
                  }}
                >
                  {pg.picture ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={pg.picture} alt="" style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ fontSize: 22 }}>📘</span>
                  )}
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: '#111', flex: 1 }}>{pg.name}</span>
                  {adsPicking === pg.id && <span style={{ fontSize: 12, color: '#C2185B' }}>Connecting…</span>}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setAdsPickToken(null);
              setAdsPickPages([]);
            }}
            style={{ marginTop: 12, background: 'none', border: 'none', color: '#6B7280', fontSize: 12.5, cursor: 'pointer', padding: 0 }}
          >
            Cancel
          </button>
        </div>
      )}
      {igPendingToken && (
        <div
          style={{
            background: '#F9FAFB',
            border: '1.5px solid #E0DEF7',
            borderRadius: 14,
            padding: '20px 18px',
            marginBottom: 16,
          }}
        >
          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#111', marginBottom: 6 }}>
            {pickerPlatform === 'facebook'
              ? 'Choose which Facebook Page(s) to connect'
              : 'Choose which Instagram account(s) to connect'}
          </div>
          <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 14 }}>
            {pickerPlatform === 'facebook'
              ? 'Select the Facebook Page(s) you want to post to.'
              : 'More than one of your Facebook Pages has a linked Instagram Business account — select one or more to connect.'}{' '}
            {
              'Don\u2019t see one? Tap Connect again and choose \u201cEdit access\u201d on Facebook\u2019s screen to share it.'
            }
          </div>
          {igPickerLoading ? (
            <div style={{ fontSize: 12.5, color: '#9CA3AF' }}>Loading accounts...</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {igCandidates.map((c) => {
                const checked = igSelected.has(c.ig_user_id);
                return (
                  <label
                    key={c.ig_user_id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '11px 14px',
                      borderRadius: 10,
                      border: `2px solid ${checked ? '#C2185B' : '#edecea'}`,
                      background: '#fff',
                      cursor: igFinalizing ? 'not-allowed' : 'pointer',
                      opacity: igFinalizing ? 0.6 : 1,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={igFinalizing}
                      onChange={() =>
                        setIgSelected((prev) => {
                          const next = new Set(prev);
                          if (next.has(c.ig_user_id)) next.delete(c.ig_user_id);
                          else next.add(c.ig_user_id);
                          return next;
                        })
                      }
                      style={{ width: 16, height: 16, accentColor: '#C2185B', flexShrink: 0, cursor: 'pointer' }}
                    />
                    {c.profile_picture_url ? (
                      <img
                        src={c.profile_picture_url}
                        alt={c.username || c.page_name || 'Instagram account'}
                        style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }}
                      />
                    ) : (
                      <div
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: '50%',
                          background: '#FDF2F8',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 16,
                        }}
                      >
                        {pickerPlatform === 'facebook' ? '📘' : '📷'}
                      </div>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>
                        {c.username
                          ? `@${c.username}`
                          : c.page_name || (pickerPlatform === 'facebook' ? 'Facebook Page' : 'Instagram account')}
                      </div>
                      {c.page_name && c.username && (
                        <div style={{ fontSize: 11.5, color: '#9CA3AF' }}>via {c.page_name}</div>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 14 }}>
            <button
              type="button"
              onClick={handleFinalizeInstagramPending}
              disabled={igFinalizing || igSelected.size === 0}
              style={{
                padding: '8px 16px',
                borderRadius: 8,
                border: 'none',
                background: '#C2185B',
                color: '#fff',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: igFinalizing || igSelected.size === 0 ? 'not-allowed' : 'pointer',
                opacity: igFinalizing || igSelected.size === 0 ? 0.5 : 1,
                fontFamily: 'var(--wf)',
              }}
            >
              {igFinalizing
                ? 'Connecting...'
                : igSelected.size > 1
                  ? `Connect ${igSelected.size} ${pickerPlatform === 'facebook' ? 'Pages' : 'accounts'}`
                  : 'Connect'}
            </button>
            <button
              type="button"
              onClick={() => {
                setIgPendingToken(null);
                setIgCandidates([]);
                setIgSelected(new Set());
              }}
              disabled={igFinalizing}
              style={{
                background: 'none',
                border: 'none',
                color: '#9CA3AF',
                fontSize: 12,
                cursor: igFinalizing ? 'not-allowed' : 'pointer',
                padding: 0,
                fontFamily: 'var(--wf)',
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {phase === 'pending' && (
        <div
          style={{
            background: '#F9FAFB',
            border: '1.5px solid #E0DEF7',
            borderRadius: 14,
            padding: '20px 18px',
            marginBottom: 16,
          }}
        >
          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#111', marginBottom: 6 }}>
            Choose {networkName || 'accounts'} to connect
          </div>
          <div style={{ fontSize: 12, color: '#6B7280', marginBottom: 14 }}>
            Select which accounts you want to manage through URI Social.
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
            {(() => {
              // Filter pages to only show the platform that initiated the connect.
              // Outstand returns type:'page' for Facebook pages and type:'instagram_account' (or similar)
              // for Instagram accounts. Ensure clicking "Connect Facebook" never shows IG accounts.
              const OUTSTAND_FACEBOOK_TYPES = new Set(['page', 'facebook', 'facebook_page']);
              const OUTSTAND_INSTAGRAM_TYPES = new Set(['instagram', 'instagram_account', 'instagram_business']);
              const platformPages = pendingPlatform
                ? availablePages.filter((p) => {
                    const rawType = (p.type ?? '').toLowerCase();
                    const rawNetwork = (p.network ?? '').toLowerCase();
                    if (pendingPlatform === 'facebook') {
                      // Accept pages that are Facebook-type or have no type info
                      if (rawNetwork) return rawNetwork === 'facebook';
                      return !rawType || OUTSTAND_FACEBOOK_TYPES.has(rawType);
                    }
                    if (pendingPlatform === 'instagram') {
                      if (rawNetwork) return rawNetwork === 'instagram';
                      return !rawType || OUTSTAND_INSTAGRAM_TYPES.has(rawType);
                    }
                    return true;
                  })
                : availablePages;
              const selectablePages = platformPages.filter((p) => !p.auto_connect);
              const autoPages = platformPages.filter((p) => p.auto_connect);
              if (selectablePages.length === 0) {
                return (
                  <div
                    style={{
                      background: '#FFF7ED',
                      border: '1.5px solid #FDBA74',
                      borderRadius: 12,
                      padding: '16px 18px',
                    }}
                  >
                    {pendingPlatform === 'instagram' ? (
                      <>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#92400E', marginBottom: 8 }}>
                          No Instagram Business account found
                        </div>
                        <div style={{ fontSize: 12, color: '#78350F', lineHeight: 1.8 }}>
                          Instagram Personal accounts cannot be connected. You need a{' '}
                          <strong>Business or Creator account</strong> linked to a Facebook Page.
                        </div>
                        <ol
                          style={{ margin: '10px 0 0 16px', padding: 0, fontSize: 12, color: '#78350F', lineHeight: 2 }}
                        >
                          <li>
                            Open the <strong>Instagram app</strong> → Profile → Menu (☰) → Settings → Account
                          </li>
                          <li>
                            Tap <strong>Switch to Professional Account</strong> → choose <strong>Business</strong> or{' '}
                            <strong>Creator</strong>
                          </li>
                          <li>
                            Go to Settings → Account → <strong>Linked Accounts</strong> → connect your Facebook Page
                          </li>
                          <li>
                            Close this panel and tap <strong>Connect</strong> on Instagram again
                          </li>
                        </ol>
                      </>
                    ) : pendingPlatform === 'facebook' ? (
                      <>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#92400E', marginBottom: 8 }}>
                          No Facebook Pages found
                        </div>
                        <div style={{ fontSize: 12, color: '#78350F', lineHeight: 1.8 }}>
                          The Facebook API only connects to <strong>Pages</strong>, not personal profiles. You must be
                          an <strong>Admin or Editor</strong> of a Page.
                        </div>
                        <ol
                          style={{ margin: '10px 0 0 16px', padding: 0, fontSize: 12, color: '#78350F', lineHeight: 2 }}
                        >
                          <li>
                            Make sure you logged in with the Facebook account that{' '}
                            <strong>owns or manages your Page</strong>
                          </li>
                          <li>
                            No Page yet?{' '}
                            <a
                              href="https://www.facebook.com/pages/create"
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: '#1877F2' }}
                            >
                              Create a Facebook Page
                            </a>{' '}
                            — it only takes a minute
                          </li>
                          <li>
                            Already have a Page but not admin? Ask the owner to add you as <strong>Admin</strong> in
                            Page Settings → Page Roles
                          </li>
                          <li>
                            Once sorted, close this panel and tap <strong>Connect</strong> on Facebook again
                          </li>
                        </ol>
                      </>
                    ) : (
                      <>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#92400E', marginBottom: 6 }}>
                          No accounts found
                        </div>
                        <div style={{ fontSize: 12, color: '#78350F' }}>
                          Make sure you have admin access to at least one Page and that your account meets the platform
                          requirements, then try connecting again.
                        </div>
                      </>
                    )}
                  </div>
                );
              }
              return (
                <>
                  {selectablePages.map((page) => {
                    const isSelected = selectedPageIds.includes(page.id);
                    return (
                      <div
                        key={page.id}
                        onClick={() =>
                          setSelectedPageIds((prev) =>
                            prev.includes(page.id) ? prev.filter((x) => x !== page.id) : [...prev, page.id]
                          )
                        }
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 12,
                          padding: '11px 14px',
                          borderRadius: 10,
                          border: `2px solid ${isSelected ? '#C2185B' : '#edecea'}`,
                          background: isSelected ? '#FDF2F8' : '#fff',
                          cursor: 'pointer',
                          transition: 'all .15s',
                        }}
                      >
                        {page.profilePictureUrl ? (
                          <img
                            src={page.profilePictureUrl}
                            alt={page.name}
                            style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: '50%',
                              background: '#E7F0FD',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 16,
                            }}
                          >
                            📘
                          </div>
                        )}
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>{page.name}</div>
                          {page.username && <div style={{ fontSize: 11.5, color: '#9CA3AF' }}>@{page.username}</div>}
                        </div>
                        <div
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: '50%',
                            border: `2px solid ${isSelected ? '#C2185B' : '#ddd'}`,
                            background: isSelected ? '#C2185B' : '#fff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          {isSelected && (
                            <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#fff' }} />
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {autoPages.length > 0 && (
                    <div style={{ fontSize: 11.5, color: '#6B7280', padding: '6px 4px' }}>
                      Instagram Business Account{autoPages.length > 1 ? 's' : ''} linked to your page
                      {autoPages.length > 1 ? 's' : ''} will be connected automatically.
                    </div>
                  )}
                </>
              );
            })()}
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <button
              type="button"
              onClick={handleFinalize}
              disabled={selectedPageIds.length === 0}
              style={{
                padding: '8px 20px',
                borderRadius: 8,
                border: 'none',
                background: selectedPageIds.length > 0 ? '#C2185B' : '#edecea',
                color: selectedPageIds.length > 0 ? '#fff' : '#aaa',
                fontSize: 13,
                fontWeight: 700,
                cursor: selectedPageIds.length > 0 ? 'pointer' : 'not-allowed',
                fontFamily: 'var(--wf)',
              }}
            >
              Connect{' '}
              {selectedPageIds.length > 0
                ? `${selectedPageIds.length} account${selectedPageIds.length !== 1 ? 's' : ''}`
                : 'accounts'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPhase('idle');
                setSessionToken(null);
                setAvailablePages([]);
                setSelectedPageIds([]);
                setPendingPlatform('');
              }}
              style={{
                background: 'none',
                border: 'none',
                color: '#9CA3AF',
                fontSize: 12.5,
                cursor: 'pointer',
                textDecoration: 'underline',
                fontFamily: 'var(--wf)',
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {/* OAuth failure — show platform-specific fix guide */}
      {connectError && (
        <div
          style={{
            background: '#FFF7ED',
            border: '1.5px solid #FDBA74',
            borderRadius: 14,
            padding: '18px 20px',
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#92400E', marginBottom: 10 }}>
              {connectError.platform === 'instagram'
                ? 'Could not connect Instagram'
                : connectError.platform === 'facebook'
                  ? 'Could not connect Facebook'
                  : 'Connection failed'}
            </div>
            <button
              type="button"
              onClick={() => setConnectError(null)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: '#9CA3AF',
                fontSize: 16,
                lineHeight: 1,
                padding: 0,
              }}
            >
              ×
            </button>
          </div>
          {connectError.error && (
            <div
              style={{
                fontSize: 11.5,
                color: '#B45309',
                marginBottom: 10,
                fontFamily: 'monospace',
                background: '#FEF3C7',
                padding: '4px 8px',
                borderRadius: 6,
              }}
            >
              {connectError.error}
            </div>
          )}
          {connectError.platform === 'facebook' ? (
            <div style={{ fontSize: 12.5, color: '#78350F', lineHeight: 1.8 }}>
              <div style={{ fontWeight: 600, marginBottom: 6 }}>Facebook requires a Page — not a personal profile.</div>
              <div>
                To connect, you need to be an <strong>Admin or Editor</strong> of a Facebook Page:
              </div>
              <ol style={{ margin: '8px 0 0 16px', padding: 0, lineHeight: 2 }}>
                <li>
                  Make sure you're logged in with the Facebook account that <strong>owns or manages the Page</strong>
                </li>
                <li>
                  Don't have a Page yet?{' '}
                  <a
                    href="https://www.facebook.com/pages/create"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: '#1877F2' }}
                  >
                    Create a Facebook Page
                  </a>
                </li>
                <li>
                  Already have a Page but aren't admin? Ask the Page owner to add you as <strong>Admin</strong> in Page
                  Settings → Page Roles
                </li>
                <li>
                  Once you have admin access, click <strong>Connect</strong> on Facebook below and try again
                </li>
              </ol>
            </div>
          ) : connectError.platform === 'instagram' ? (
            <div style={{ fontSize: 12.5, color: '#78350F', lineHeight: 1.8 }}>
              <div style={{ fontWeight: 600, marginBottom: 6 }}>Instagram Personal accounts cannot be connected.</div>
              <div>
                You need an <strong>Instagram Business or Creator account</strong> linked to a Facebook Page:
              </div>
              <ol style={{ margin: '8px 0 0 16px', padding: 0, lineHeight: 2 }}>
                <li>
                  Open the <strong>Instagram app</strong> → Profile → Menu (☰) → Settings → Account
                </li>
                <li>
                  Tap <strong>Switch to Professional Account</strong> and choose <strong>Business</strong> or{' '}
                  <strong>Creator</strong>
                </li>
                <li>
                  Go to Settings → Account → <strong>Linked Accounts</strong> and connect your Facebook Page
                </li>
                <li>
                  Come back here and tap <strong>Connect</strong> on Instagram again
                </li>
              </ol>
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: '#78350F' }}>
              Please try again. If the problem persists, make sure you are authorising with the correct account and have
              granted all requested permissions.
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 40 }}>
          <div
            style={{
              width: 28,
              height: 28,
              border: '3px solid #edecea',
              borderTopColor: '#C2185B',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
            }}
          />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* WhatsApp connect isn't in use right now — hidden in production only,
             left visible in dev/staging so it can still be tested there. */}
          {PLATFORMS.filter((p) => !(p.id === 'whatsapp' && IS_PRODUCTION)).map((p) => {
            const s = statuses[p.id];
            const linked = s?.linked ?? false;
            const isBusy = disconnecting === p.id || connecting === p.id;
            const adsExpired = p.id === 'facebook_ads' && s?.meta_connection_state === 'expired';
            return (
              // Two real section headings, not just an invisible scroll target —
              // PLATFORMS is ordered organic-then-ads (see its own comment) so
              // 'linkedin'/'facebook_ads' are exactly where each group starts.
              // Connected Accounts' own sub-nav (and Campaign Manager's Ad
              // Accounts entry) scrolls straight to the one it means.
              <React.Fragment key={p.id}>
                {p.id === 'linkedin' && (
                  <h3
                    id="connections-section-social"
                    style={{
                      fontSize: 12.5,
                      fontWeight: 800,
                      color: '#999',
                      textTransform: 'uppercase',
                      letterSpacing: '.04em',
                      margin: '4px 0 2px',
                    }}
                  >
                    Social Accounts
                  </h3>
                )}
                {p.id === 'facebook_ads' && (
                  <h3
                    id="connections-section-ads"
                    style={{
                      fontSize: 12.5,
                      fontWeight: 800,
                      color: '#999',
                      textTransform: 'uppercase',
                      letterSpacing: '.04em',
                      margin: '14px 0 2px',
                    }}
                  >
                    Ad Accounts
                  </h3>
                )}
                <div id={`platform-card-${p.id}`}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      padding: '14px 16px',
                      borderRadius: 12,
                      border: `1.5px solid ${adsExpired ? '#E8A5A5' : linked ? p.color + '44' : '#edecea'}`,
                      background: adsExpired ? '#FFF5F5' : linked ? p.bg : '#fff',
                      transition: 'all .15s',
                    }}
                  >
                    <div
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 11,
                        background: linked ? '#fff' : p.bg,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        boxShadow: '0 1px 4px rgba(0,0,0,.06)',
                      }}
                    >
                      {PLATFORM_ICON[p.id]}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 700, color: '#111' }}>{p.label}</span>
                        <BrandTooltip title={p.tooltip} arrow placement="right">
                          <span style={{ display: 'inline-flex', cursor: 'help' }}>
                            <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="#ccc" strokeWidth="2">
                              <circle cx="12" cy="12" r="10" />
                              <path d="M12 16v-4M12 8h.01" />
                            </svg>
                          </span>
                        </BrandTooltip>
                      </div>
                      {linked ? (
                        <div style={{ fontSize: 11.5, color: '#555', marginTop: 1 }}>
                          {s?.account_name || s?.username || s?.phone || 'Connected'}
                          {p.id === 'facebook_ads' && s?.meta_connection_state === 'ads_no_whatsapp' && (
                            <span style={{ color: '#a15c00' }}> — WhatsApp not linked yet</span>
                          )}
                          {adsExpired && (
                            <div style={{ color: '#c62828', marginTop: 3, lineHeight: 1.45 }}>
                              Your connection has expired. Reconnect so your ads run from this Page and its messages
                              reach your inbox. Until you do, you can&rsquo;t launch new ads.
                            </div>
                          )}
                          {/* Meta refused to give URI advertising access to the Page.
                            Reconnecting re-runs the identical grant and is refused
                            identically — one client tried several times. Name the
                            thing the client can actually change: their own role. */}
                          {p.id === 'facebook_ads' && s?.meta_connection_state === 'page_not_shared' && (
                            <span style={{ color: '#c62828' }}>
                              {' '}
                              — approve Uri Creative (URI Social) as a partner in Meta Business Suite (Settings → Requests) to run
                              ads from this Page.{' '}
                              <a
                                href="https://business.facebook.com/latest/settings/requests"
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: '#C2185B', fontWeight: 700 }}
                              >
                                Open requests
                              </a>
                            </span>
                          )}
                          {p.id === 'google_ads' && s?.google_mode === 'uri' && (
                            <span style={{ color: '#1a7f37' }}>
                              {' '}
                              — nothing to connect; you pay only from your URI wallet
                            </span>
                          )}
                          {p.id === 'google_ads' &&
                            s?.google_mode === 'own' &&
                            s?.google_connection_state === 'needs_account_selection' && (
                              <span style={{ color: '#4285F4' }}> — choose or create your Ads account below</span>
                            )}
                          {p.id === 'google_ads' && s?.google_connection_state === 'manager_link_pending' && (
                            <span style={{ color: '#a15c00' }}>
                              {' '}
                              — waiting for you to accept the link in Google Ads
                            </span>
                          )}
                          {p.id === 'google_ads' && s?.google_connection_state === 'manager_link_refused' && (
                            <span style={{ color: '#c62828' }}> — Google would not link this account</span>
                          )}
                          {p.id === 'google_ads' && s?.google_connection_state === 'manager_link_declined' && (
                            <span style={{ color: '#c62828' }}> — link request declined or removed</span>
                          )}
                          {p.id === 'google_ads' &&
                            s?.google_connection_state === 'ready' &&
                            !s?.google_whatsapp_number && (
                              <span style={{ color: '#a15c00' }}> — add a WhatsApp number below</span>
                            )}
                        </div>
                      ) : (
                        <div style={{ fontSize: 11.5, color: '#bbb', marginTop: 1 }}>
                          {p.id === 'facebook_ads'
                            ? 'No ads Page connected yet'
                            : p.id === 'google_ads'
                              ? s?.google_mode === 'own'
                                ? 'Your Google Ads account isn’t connected yet'
                                : 'Google ads run by URI are being set up'
                              : 'Not connected'}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: adsExpired ? '#c62828' : linked ? '#4caf50' : '#ddd',
                          boxShadow: adsExpired
                            ? '0 0 6px rgba(198,40,40,.4)'
                            : linked
                              ? '0 0 6px rgba(76,175,80,.5)'
                              : 'none',
                        }}
                      />
                      {p.comingSoon ? (
                        <span
                          style={{
                            padding: '5px 12px',
                            borderRadius: 7,
                            border: '1px solid #E5E7EB',
                            background: '#F9FAFB',
                            fontSize: 11.5,
                            color: '#9CA3AF',
                            fontWeight: 600,
                            fontFamily: 'var(--wf)',
                            letterSpacing: 0.2,
                          }}
                        >
                          Coming Soon
                        </span>
                      ) : linked && p.id === 'facebook_ads' ? (
                        // No disconnect endpoint exists for this ads-scoped connection —
                        // the meaningful action here is reconnecting (e.g. after
                        // 'expired'), which just re-runs the same OAuth grant and
                        // overwrites it.
                        <button
                          type="button"
                          onClick={() => handleConnect(p.id, p.flow)}
                          disabled={isBusy}
                          style={{
                            padding: '5px 12px',
                            borderRadius: 7,
                            border: adsExpired ? '1px solid #C2185B' : '1px solid #edecea',
                            background: adsExpired ? '#C2185B' : '#fff',
                            fontSize: 12,
                            color: adsExpired ? '#fff' : '#888',
                            fontWeight: adsExpired ? 700 : 400,
                            cursor: 'pointer',
                            fontFamily: 'var(--wf)',
                            opacity: isBusy ? 0.5 : 1,
                          }}
                        >
                          Reconnect
                        </button>
                      ) : p.id === 'google_ads' && (linked || s?.google_mode !== 'own') ? (
                        // No button here on purpose — Google Ads has no per-brand token
                        // to expire (it authenticates as URI's own admin identity, see
                        // the backend's google_ads_connection.py) and no disconnect
                        // endpoint exists. Whatever action is relevant for the current
                        // sub-state (choose/create account, check link status) is
                        // already surfaced by the panels below the card.
                        <></>
                      ) : linked && (p.id === 'facebook' || p.id === 'instagram' || p.id === 'tiktok') ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {(s?.accounts?.length ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedAccountLists((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(p.id)) next.delete(p.id);
                                  else next.add(p.id);
                                  return next;
                                })
                              }
                              aria-label={
                                expandedAccountLists.has(p.id) ? 'Collapse connected pages' : 'Show connected pages'
                              }
                              style={{
                                width: 24,
                                height: 24,
                                borderRadius: 6,
                                border: '1px solid #edecea',
                                background: '#fff',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              <svg
                                width={12}
                                height={12}
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="#888"
                                strokeWidth="2.5"
                                style={{
                                  transform: expandedAccountLists.has(p.id) ? 'rotate(180deg)' : 'none',
                                  transition: 'transform .15s',
                                }}
                              >
                                <path d="M6 9l6 6 6-6" />
                              </svg>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                title: `Disconnect all ${p.label} accounts?`,
                                message: `This disconnects every ${p.label} page/account currently connected. You can reconnect them later, but any scheduled posts tied to them may be affected.`,
                                confirmText: 'Disconnect All',
                                run: () => handleDisconnectAllPlatform(p.id),
                              })
                            }
                            disabled={isBusy}
                            style={{
                              padding: '5px 12px',
                              borderRadius: 7,
                              border: '1px solid #edecea',
                              background: '#fff',
                              fontSize: 12,
                              color: '#888',
                              cursor: 'pointer',
                              fontFamily: 'var(--wf)',
                              opacity: isBusy ? 0.5 : 1,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {disconnecting === `${p.id}:all` ? (
                              <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                                <span
                                  style={{
                                    width: 10,
                                    height: 10,
                                    border: '2px solid #ccc',
                                    borderTopColor: '#888',
                                    borderRadius: '50%',
                                    display: 'inline-block',
                                    animation: 'spin 0.7s linear infinite',
                                  }}
                                />
                                Disconnecting...
                              </span>
                            ) : (
                              'Disconnect All'
                            )}
                          </button>
                        </div>
                      ) : linked ? (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              title: `Disconnect ${p.label}?`,
                              message: `This disconnects your ${p.label} account. You can reconnect it again at any time.`,
                              confirmText: 'Disconnect',
                              run: () => handleDisconnect(p.id),
                            })
                          }
                          disabled={isBusy}
                          style={{
                            padding: '5px 12px',
                            borderRadius: 7,
                            border: '1px solid #edecea',
                            background: '#fff',
                            fontSize: 12,
                            color: '#888',
                            cursor: 'pointer',
                            fontFamily: 'var(--wf)',
                            opacity: isBusy ? 0.5 : 1,
                          }}
                        >
                          {disconnecting === p.id ? (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <span
                                style={{
                                  width: 10,
                                  height: 10,
                                  border: '2px solid #ccc',
                                  borderTopColor: '#888',
                                  borderRadius: '50%',
                                  display: 'inline-block',
                                  animation: 'spin 0.7s linear infinite',
                                }}
                              />
                              Disconnecting...
                            </span>
                          ) : (
                            'Disconnect'
                          )}
                        </button>
                      ) : p.id === 'facebook' ? (
                        <button
                          type="button"
                          onClick={() => handleConnect('facebook', 'facebook_direct_oauth')}
                          disabled={isBusy}
                          title="Log in with Meta. Posts are sent straight to your Facebook Page."
                          style={{
                            padding: '5px 14px',
                            borderRadius: 7,
                            border: 'none',
                            background: p.color,
                            fontSize: 12,
                            color: '#fff',
                            cursor: 'pointer',
                            fontWeight: 600,
                            fontFamily: 'var(--wf)',
                            opacity: isBusy ? 0.5 : 1,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {connecting === p.id ? 'Connecting...' : 'Connect'}
                        </button>
                      ) : p.id === 'tiktok' ? (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            onClick={() => handleConnect('tiktok', 'tiktok_direct_oauth')}
                            disabled={isBusy}
                            title="Log in with TikTok directly. Posts are sent straight to TikTok."
                            style={{
                              padding: '5px 12px',
                              borderRadius: 7,
                              border: 'none',
                              background: p.color,
                              fontSize: 12,
                              color: '#fff',
                              cursor: 'pointer',
                              fontWeight: 600,
                              fontFamily: 'var(--wf)',
                              opacity: isBusy ? 0.5 : 1,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {connecting === p.id ? 'Connecting...' : 'Connect'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleConnect(p.id, p.flow)}
                          disabled={isBusy}
                          style={{
                            padding: '5px 14px',
                            borderRadius: 7,
                            border: 'none',
                            background: p.color,
                            fontSize: 12,
                            color: '#fff',
                            cursor: 'pointer',
                            fontWeight: 600,
                            fontFamily: 'var(--wf)',
                            opacity: isBusy ? 0.5 : 1,
                          }}
                        >
                          {connecting === p.id ? (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <span
                                style={{
                                  width: 10,
                                  height: 10,
                                  border: '2px solid rgba(255,255,255,0.4)',
                                  borderTopColor: '#fff',
                                  borderRadius: '50%',
                                  display: 'inline-block',
                                  animation: 'spin 0.7s linear infinite',
                                }}
                              />
                              Connecting...
                            </span>
                          ) : (
                            'Connect'
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                  {(p.id === 'facebook' || p.id === 'instagram' || p.id === 'tiktok') &&
                    linked &&
                    expandedAccountLists.has(p.id) &&
                    (s?.accounts?.length ?? 0) > 0 && (
                      <div
                        style={{
                          padding: '8px',
                          background: '#fafafa',
                          borderRadius: '0 0 12px 12px',
                          border: '1.5px solid #edecea',
                          borderTop: 'none',
                          marginTop: -8,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        {(s?.accounts ?? []).map((account, idx) => {
                          const accountKey = account.outstand_account_id || account.id || String(idx);
                          const rowBusy = disconnecting === `${p.id}:${accountKey}`;
                          // Outstand is no longer used, so an account still connected through
                          // it can't publish — prompt a direct reconnect (Meta / TikTok login).
                          const viaOutstand =
                            (p.id === 'tiktok' || p.id === 'facebook') &&
                            !account.connected_via?.startsWith(`${p.id}_direct`);
                          return (
                            <div
                              key={accountKey}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 10,
                                padding: '8px 10px',
                                borderRadius: 8,
                                background: '#fff',
                                border: '1px solid #edecea',
                              }}
                            >
                              <span style={{ fontSize: 12.5, color: '#333', fontWeight: 500, minWidth: 0 }}>
                                {account.account_name || account.username || 'Connected page'}

                                {viaOutstand && (
                                  <span
                                    style={{
                                      display: 'block',
                                      color: '#a15c00',
                                      fontWeight: 600,
                                      fontSize: 11.5,
                                      marginTop: 2,
                                    }}
                                  >
                                    This account needs to be reconnected to keep publishing.
                                  </span>
                                )}
                                {/* is_active is only ever explicitly false when Outstand itself
                                  has flagged this connection unhealthy — undefined/null means
                                  Outstand didn't report a status at all and must not be shown
                                  as a problem (see social_account_service.get_user_connections). */}
                                {account.is_active === false && (
                                  <span style={{ color: '#c62828', fontWeight: 700 }}> — needs reconnecting</span>
                                )}
                              </span>
                              {viaOutstand && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleConnect(
                                      p.id,
                                      p.id === 'tiktok' ? 'tiktok_direct_oauth' : 'facebook_direct_oauth'
                                    )
                                  }
                                  disabled={isBusy}
                                  style={{
                                    padding: '4px 10px',
                                    borderRadius: 6,
                                    border: 'none',
                                    background: p.color,
                                    fontSize: 11.5,
                                    color: '#fff',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                    fontFamily: 'var(--wf)',
                                    opacity: isBusy ? 0.5 : 1,
                                    flexShrink: 0,
                                  }}
                                >
                                  Reconnect
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    title: 'Disconnect this account?',
                                    message: `This disconnects "${account.account_name || account.username || 'this account'}" from ${p.label}. You can reconnect it again at any time.`,
                                    confirmText: 'Disconnect',
                                    run: () => handleDisconnectAccount(p.id, account),
                                  })
                                }
                                disabled={rowBusy}
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: 6,
                                  border: '1px solid #edecea',
                                  background: '#fff',
                                  fontSize: 11.5,
                                  color: '#888',
                                  cursor: 'pointer',
                                  fontFamily: 'var(--wf)',
                                  opacity: rowBusy ? 0.5 : 1,
                                  flexShrink: 0,
                                }}
                              >
                                {rowBusy ? 'Disconnecting...' : 'Disconnect'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  {(p.id === 'facebook_ads' || p.id === 'google_ads') && adsWaLoaded && (
                    // The number Jane's ads route to on WhatsApp — separate from
                    // whether a Facebook Page is connected above: launches always
                    // work via a wa.me link, so this is settable and visible on its
                    // own instead of only surfacing reactively inside a campaign
                    // chat when a launch already failed asking for it.
                    <div
                      style={{
                        padding: '12px 16px',
                        background: '#fafafa',
                        borderRadius: '0 0 12px 12px',
                        border: '1.5px solid #edecea',
                        borderTop: 'none',
                        marginTop: -8,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: '#666' }}>Ads WhatsApp number</div>
                      <div style={{ fontSize: 11, color: '#999', marginBottom: 2 }}>
                        Where leads from your ads land — not the number above.
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          type="tel"
                          value={adsWaInput}
                          onChange={(e) => setAdsWaInput(e.target.value)}
                          placeholder="e.g. 0803 123 4567"
                          style={{
                            flex: 1,
                            padding: '8px 12px',
                            borderRadius: 8,
                            border: '1.5px solid #e0e0e0',
                            fontSize: 12.5,
                            fontFamily: 'var(--wf)',
                          }}
                        />
                        <button
                          type="button"
                          onClick={saveAdsWhatsapp}
                          disabled={adsWaSaving || !adsWaInput.trim() || adsWaInput.trim() === adsWaNumber}
                          style={{
                            padding: '8px 16px',
                            borderRadius: 8,
                            border: 'none',
                            background: '#C2185B',
                            color: '#fff',
                            fontSize: 12,
                            fontWeight: 600,
                            fontFamily: 'var(--wf)',
                            cursor: 'pointer',
                            opacity: adsWaSaving || !adsWaInput.trim() || adsWaInput.trim() === adsWaNumber ? 0.5 : 1,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {adsWaSaving ? 'Saving...' : 'Save'}
                        </button>
                      </div>
                      {adsWaError && <div style={{ fontSize: 11.5, color: '#e53935' }}>{adsWaError}</div>}
                      {!adsWaNumber && !adsWaError && (
                        <div style={{ fontSize: 11.5, color: '#a15c00' }}>
                          Not set yet — Jane will ask for this the first time you build an ad.
                        </div>
                      )}
                      {/* Shown UNCONDITIONALLY, not only when we detect a mismatch, because we
                        cannot detect one: reading whether a number is linked to a Page needs
                        whatsapp_business_management, a scope our token doesn't hold, so
                        whatsapp_linked_to_page is almost always null. Kept as plain helper
                        text in the muted colour — it's a requirement to state, not a problem
                        with what the user has entered. */}
                      {adsWaNumber && s?.whatsapp_linked_to_page !== true && (
                        <div style={{ fontSize: 11, color: '#999', lineHeight: 1.5 }}>
                          {p.id === 'google_ads'
                            ? 'This is the number people message when they tap your Google ad.'
                            : `Must match the WhatsApp number linked to your ${s?.account_name || 'Facebook'} Page in Meta.`}{' '}
                          {s?.whatsapp_link_url && (
                            <a
                              href={s.whatsapp_link_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: '#C2185B' }}
                            >
                              Check in Meta
                            </a>
                          )}
                        </div>
                      )}
                      {adsWaNumber && s?.whatsapp_linked_to_page === true && (
                        <div style={{ fontSize: 11.5, color: '#1a7f37' }}>
                          Linked to your {s?.account_name || 'Facebook'} Page — ads can receive messages and report
                          conversations.
                        </div>
                      )}
                    </div>
                  )}
                  {p.id === 'google_ads' && <GoogleAdsReturn onChanged={loadStatuses} />}
                  {p.id === 'google_ads' && (
                    <div
                      style={{
                        padding: '12px 14px 4px',
                        background: '#F7FAFF',
                        border: '1.5px solid #1A73E833',
                        borderTop: 'none',
                        borderBottom: 'none',
                      }}
                    >
                      <GoogleAdsModePicker
                        mode={s?.google_mode === 'uri' ? 'uri' : 'own'}
                        uriReady={!!s?.google_uri_managed}
                        ownReady={s?.google_connection_state === 'ready'}
                        onChanged={loadStatuses}
                      />
                    </div>
                  )}
                  {p.id === 'google_ads' &&
                    s?.google_mode === 'own' &&
                    s?.google_connection_state === 'needs_account_selection' && (
                      <GoogleAdsChooser
                        onChanged={loadStatuses}
                        canCreate={s?.google_can_create_account}
                        signinVerified={s?.google_signin_verified}
                      />
                    )}
                  {p.id === 'google_ads' &&
                    s?.google_mode === 'own' &&
                    linked &&
                    s?.google_connection_state !== 'needs_account_selection' && (
                      <GoogleAdsLinkPanel
                        state={s?.google_connection_state ?? ''}
                        customerId={s?.google_customer_id}
                        accountName={s?.account_name}
                        managerId={s?.google_manager_id}
                        detail={s?.google_link_detail}
                        createdByUri={s?.google_created_by_uri}
                        currency={s?.google_currency}
                        signinVerified={s?.google_signin_verified}
                        finishing={s?.google_finishing}
                        onChanged={loadStatuses}
                      />
                    )}
                  {p.id === 'linkedin' && linked && liPages && liPages.pages.length > 0 && (
                    <div
                      style={{
                        padding: '10px 16px',
                        background: '#f9fbff',
                        borderRadius: '0 0 12px 12px',
                        border: '1.5px solid #0A66C244',
                        borderTop: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                      }}
                    >
                      <span style={{ fontSize: 12, color: '#555', whiteSpace: 'nowrap' }}>Posting as</span>
                      <select
                        title="LinkedIn posting target"
                        value={liPages.active_author_urn}
                        disabled={liPagesLoading}
                        onChange={async (e) => {
                          const urn = e.target.value;
                          setLiPagesLoading(true);
                          try {
                            await SocialConnectionService.linkedinSelectPage(urn);
                            setLiPages((prev) => (prev ? { ...prev, active_author_urn: urn } : prev));
                          } catch {
                            /* noop */
                          } finally {
                            setLiPagesLoading(false);
                          }
                        }}
                        style={{
                          flex: 1,
                          padding: '5px 10px',
                          borderRadius: 7,
                          border: '1.5px solid #0A66C244',
                          fontSize: 12,
                          fontFamily: 'var(--wf)',
                          background: '#fff',
                          color: '#111',
                          cursor: 'pointer',
                          outline: 'none',
                          opacity: liPagesLoading ? 0.5 : 1,
                        }}
                      >
                        <option value={liPages.personal_profile.urn}>{liPages.personal_profile.name} (Personal)</option>
                        {liPages.pages.map((page) => (
                          <option key={page.urn} value={page.urn}>
                            {page.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {p.id === 'whatsapp' && waExpanded && !linked && (
                    <div
                      style={{
                        padding: '12px 16px',
                        background: '#f9f9f9',
                        borderRadius: '0 0 12px 12px',
                        border: '1.5px solid #25D36644',
                        borderTop: 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <input
                        type="tel"
                        placeholder="+1 234 567 8900"
                        value={waPhone}
                        onChange={(e) => setWaPhone(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleWhatsappSubmit()}
                        aria-label="WhatsApp phone number"
                        style={{
                          padding: '9px 13px',
                          borderRadius: 8,
                          border: '1.5px solid #25D366',
                          fontSize: 13,
                          fontFamily: 'var(--wf)',
                          outline: 'none',
                          background: '#fff',
                        }}
                      />
                      {waError && <div style={{ fontSize: 12, color: '#e53935' }}>{waError}</div>}
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          onClick={handleWhatsappSubmit}
                          disabled={!waPhone.trim() || connecting === 'whatsapp'}
                          style={{
                            padding: '7px 16px',
                            borderRadius: 7,
                            border: 'none',
                            background: '#25D366',
                            color: '#fff',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                            fontFamily: 'var(--wf)',
                            opacity: !waPhone.trim() || connecting === 'whatsapp' ? 0.5 : 1,
                          }}
                        >
                          {connecting === 'whatsapp' ? 'Connecting...' : 'Connect WhatsApp'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWaExpanded(false);
                            setWaError('');
                          }}
                          style={{
                            padding: '7px 12px',
                            borderRadius: 7,
                            border: '1px solid #edecea',
                            background: '#fff',
                            color: '#888',
                            fontSize: 12,
                            cursor: 'pointer',
                            fontFamily: 'var(--wf)',
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </React.Fragment>
            );
          })}
        </div>
      )}
      <ConfirmDialog
        isOpen={!!confirmAction}
        title={confirmAction?.title || ''}
        message={confirmAction?.message || ''}
        confirmText={confirmAction?.confirmText || 'Disconnect'}
        cancelText="Cancel"
        confirmColor="#EF4444"
        onConfirm={() => confirmAction?.run()}
        onCancel={() => setConfirmAction(null)}
      />
    </SubPage>
  );
};

/* ── Subpages ────────────────────────────────────────────────────────────── */
const PLATFORM_COLORS: Record<string, string> = {
  instagram: '#E1306C',
  facebook: '#1877F2',
  linkedin: '#0A66C2',
  x: '#000',
  twitter: '#1DA1F2',
  tiktok: '#010101',
  youtube: '#FF0000',
  threads: '#000',
  bluesky: '#0085FF',
  pinterest: '#E60023',
};

const fmt = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(1)}K` : String(n);
const platformIcon: Record<string, string> = {
  instagram: '📸',
  facebook: '👥',
  linkedin: '💼',
  x: '𝕏',
  twitter: '𝕏',
  tiktok: '🎵',
  youtube: '▶️',
  threads: '🧵',
  bluesky: '🦋',
  pinterest: '📌',
};

const PLATFORM_ENGAGEMENT_NOTE: Record<string, string> = {
  facebook: 'Facebook only provides follower count at the account level.',
  instagram: 'Instagram only provides follower, following, and media count.',
  linkedin: 'LinkedIn only provides follower count at the account level.',
  bluesky: 'BlueSky has limited metric support.',
  tiktok: 'TikTok has not reported metrics for this account yet.',
};

const fmt12h = (h: number) => `${h % 12 || 12}${h >= 12 ? 'PM' : 'AM'}`;

const CalPerfSection = ({ data }: { data: CalendarPerformanceData }) => {
  const formatEntries = Object.entries(data.avg_engagement_by_format).sort((a, b) => b[1] - a[1]);
  const topicEntries = Object.entries(data.avg_engagement_by_topic).sort((a, b) => b[1] - a[1]);
  const maxFmt = formatEntries[0]?.[1] ?? 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        {[
          { label: 'Posts Published', value: data.post_count },
          { label: 'With Analytics', value: data.analytics_count },
          { label: 'Best Time', value: fmt12h(data.best_posting_hour) },
        ].map(({ label, value }) => (
          <div
            key={label}
            style={{ padding: '14px 16px', background: '#fff', borderRadius: 12, border: '1px solid #edecea' }}
          >
            <div
              style={{
                fontSize: 11,
                color: '#999',
                fontWeight: 600,
                textTransform: 'uppercase' as const,
                letterSpacing: 0.5,
                marginBottom: 6,
              }}
            >
              {label}
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, color: '#111', lineHeight: 1 }}>{value}</div>
          </div>
        ))}
      </div>

      {/* Top formats */}
      {formatEntries.length > 0 && (
        <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #edecea', padding: '16px 18px' }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: '#555',
              marginBottom: 12,
              textTransform: 'uppercase' as const,
              letterSpacing: 0.4,
            }}
          >
            Top Formats
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {formatEntries.map(([fmt, rate], i) => (
              <div key={fmt}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span
                    style={{
                      fontSize: 12.5,
                      fontWeight: i === 0 ? 700 : 500,
                      color: i === 0 ? '#C2185B' : '#333',
                      textTransform: 'capitalize' as const,
                    }}
                  >
                    {fmt.replace(/_/g, ' ')}
                    {i === 0 && ' ★'}
                  </span>
                  <span style={{ fontSize: 12, color: '#666' }}>{rate.toFixed(1)}%</span>
                </div>
                <div style={{ height: 6, borderRadius: 4, background: '#f0eeeb' }}>
                  <div
                    style={{
                      height: '100%',
                      borderRadius: 4,
                      width: `${(rate / maxFmt) * 100}%`,
                      background: i === 0 ? '#C2185B' : '#ddd',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top topics */}
      {topicEntries.length > 0 && (
        <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #edecea', padding: '16px 18px' }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: '#555',
              marginBottom: 12,
              textTransform: 'uppercase' as const,
              letterSpacing: 0.4,
            }}
          >
            Top Topics
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {topicEntries.map(([topic, rate], i) => (
              <div
                key={topic}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: i === 0 ? 'rgba(194,24,91,.04)' : '#fafafa',
                  border: `1px solid ${i === 0 ? 'rgba(194,24,91,.15)' : '#f0eeeb'}`,
                }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 600, color: '#333', textTransform: 'capitalize' as const }}>
                  {i === 0 && '🏆 '}
                  {topic}
                </span>
                <span style={{ fontSize: 12, color: '#666', fontWeight: 600 }}>{rate.toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// Small bar trend for a daily series (reach / views over the selected range).
const DailyBars = ({ points, color, label }: { points: DailyPoint[]; color: string; label: string }) => {
  if (points.length < 2) return null;
  const max = Math.max(...points.map((p) => p.value), 1);
  const total = points.reduce((sum, p) => sum + p.value, 0);
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 11, color: '#bbb', textTransform: 'uppercase', letterSpacing: 0.4 }}>{label}</span>
        <span style={{ fontSize: 11, color: '#999' }}>
          {points[0].date.slice(5)} – {points[points.length - 1].date.slice(5)} · {fmt(total)} total
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 44 }}>
        {points.map((p) => (
          <div
            key={p.date}
            title={`${p.date}: ${p.value.toLocaleString()}`}
            style={{
              flex: 1,
              minWidth: 1,
              height: `${Math.max((p.value / max) * 100, p.value > 0 ? 6 : 2)}%`,
              borderRadius: 2,
              background: p.value > 0 ? color : '#edecea',
              opacity: 0.85,
            }}
          />
        ))}
      </div>
    </div>
  );
};

// Per-platform metrics, in the order they read best. Views and Saves only appear where the
// platform reports them (Views also when it differs from Impressions).
const platformMetricRows = (stats: {
  views?: number;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves?: number;
  avg_engagement_rate: number;
}): [string, string][] => {
  const rows: [string, string][] = [];
  if (stats.views && stats.views !== stats.impressions) rows.push(['Views', fmt(stats.views)]);
  rows.push(['Impressions', fmt(stats.impressions)]);
  rows.push(
    ['Reach', fmt(stats.reach)],
    ['Likes', fmt(stats.likes)],
    ['Comments', fmt(stats.comments)],
    ['Shares', fmt(stats.shares)]
  );
  if (stats.saves) rows.push(['Saves', fmt(stats.saves)]);
  rows.push(['Eng.', `${stats.avg_engagement_rate}%`]);
  return rows;
};

const PerformancePage = ({
  onJane,
  isMobile,
  onOpenSectionNav,
}: {
  onJane: () => void;
  isMobile?: boolean;
  onOpenSectionNav?: () => void;
}) => {
  const [view, setView] = useState<'posts' | 'accounts' | 'intel'>('posts');
  const [data, setData] = useState<PerformanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [days, setDays] = useState(30);
  const [expandedPost, setExpandedPost] = useState<string | null>(null);
  const [accountData, setAccountData] = useState<AccountMetricsData | null>(null);
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState(false);
  const [calPerf, setCalPerf] = useState<CalendarPerformanceData | null>(null);

  useEffect(() => {
    SocialMediaAgentService.getCalendarPerformance()
      .then((res) => {
        if (res.status && res.responseData) setCalPerf(res.responseData);
      })
      .catch(() => {
        /* non-critical */
      });
  }, []);

  useEffect(() => {
    setLoading(true);
    setError(false);
    SocialMediaAgentService.getPerformance(days)
      .then((res) => {
        if (res.status && res.responseData) setData(res.responseData);
        else setError(true);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [days]);

  useEffect(() => {
    setAccountLoading(true);
    setAccountError(false);
    SocialMediaAgentService.getAccountMetrics(days)
      .then((res) => {
        if (res.status && res.responseData) setAccountData(res.responseData);
        else setAccountError(true);
      })
      .catch(() => setAccountError(true))
      .finally(() => setAccountLoading(false));
  }, [days]);

  const statCard = (label: string, value: string | number, sub?: string, color = '#111', tip?: string) => (
    <div style={{ padding: '14px 16px', background: '#fff', borderRadius: 12, border: '1px solid #edecea' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          fontSize: 11,
          color: '#999',
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: 0.5,
          marginBottom: 6,
        }}
      >
        {label}
        {tip && (
          <BrandTooltip title={tip} arrow placement="top">
            <span style={{ display: 'inline-flex', cursor: 'help', textTransform: 'none' }}>
              <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="#ccc" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4M12 8h.01" />
              </svg>
            </span>
          </BrandTooltip>
        )}
      </div>
      <div style={{ fontSize: 22, fontWeight: 800, color, lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: '#bbb', marginTop: 4 }}>{sub}</div>}
    </div>
  );

  return (
    <SubPage
      title="Performance"
      icon="chart"
      desc={
        view === 'posts'
          ? 'Real-time insights from your published posts'
          : view === 'accounts'
            ? 'Account-level metrics for your connected social profiles'
            : 'Industry keyword trends powered by Google'
      }
      onJane={onJane}
      isMobile={isMobile}
      onOpenSectionNav={onOpenSectionNav}
    >
      {/* View toggle */}
      <div
        style={{
          display: 'inline-flex',
          background: '#f5f4f0',
          borderRadius: 22,
          padding: 3,
          marginBottom: 14,
        }}
      >
        {(['posts', 'accounts', 'intel'] as const)
          .filter((v) => !isHiddenOnProd(v))
          .map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              style={{
                padding: '5px 16px',
                borderRadius: 18,
                border: 'none',
                background: view === v ? '#fff' : 'transparent',
                color: view === v ? '#C2185B' : '#888',
                fontSize: 12.5,
                fontWeight: view === v ? 700 : 500,
                cursor: 'pointer',
                fontFamily: 'var(--wf)',
                boxShadow: view === v ? '0 1px 3px rgba(0,0,0,.08)' : 'none',
                transition: 'all 0.15s',
                textTransform: 'capitalize',
              }}
            >
              {v === 'posts' ? 'Posts' : v === 'accounts' ? 'Accounts' : 'Market Intel'}
            </button>
          ))}
      </div>

      {/* Range selector (not shown for Market Intel) */}
      {view !== 'intel' && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              style={{
                padding: '5px 14px',
                borderRadius: 20,
                border: `1.5px solid ${days === d ? '#C2185B' : '#e5e3df'}`,
                background: days === d ? '#fdf0f6' : '#fff',
                color: days === d ? '#C2185B' : '#666',
                fontSize: 12.5,
                fontWeight: days === d ? 700 : 500,
                cursor: 'pointer',
                fontFamily: 'var(--wf)',
              }}
            >
              {d}d
            </button>
          ))}
          <span style={{ marginLeft: 'auto', fontSize: 12, color: '#bbb', alignSelf: 'center' }}>Last {days} days</span>
        </div>
      )}

      {/* ── MARKET INTEL VIEW ── */}
      {view === 'intel' && <IntelPage onJane={onJane} embedded />}

      {/* ── POSTS VIEW ── */}
      {view === 'posts' && (
        <>
          {loading && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    style={{
                      height: 80,
                      borderRadius: 12,
                      background: 'linear-gradient(90deg, #f5f4f0 25%, #edecea 50%, #f5f4f0 75%)',
                      backgroundSize: '200% 100%',
                      animation: 'shimmer 1.5s infinite',
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {!loading && error && (
            <div
              style={{
                background: '#fff',
                borderRadius: 12,
                border: '1px solid #edecea',
                padding: 24,
                textAlign: 'center',
              }}
            >
              <I n="chart" s={32} c="#e5e3df" />
              <div style={{ fontSize: 13, color: '#999', marginTop: 10 }}>
                Could not load performance data. Please try again.
              </div>
            </div>
          )}

          {!loading && !error && data && !data.has_data && (
            <>
              {calPerf?.has_data ? (
                <CalPerfSection data={calPerf} />
              ) : (
                <div
                  style={{
                    background: '#fff',
                    borderRadius: 12,
                    border: '1px solid #edecea',
                    padding: 28,
                    textAlign: 'center',
                  }}
                >
                  <I n="chart" s={36} c="rgba(194,24,91,.25)" />
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#111', marginTop: 12, marginBottom: 6 }}>
                    No published posts yet
                  </div>
                  <div style={{ fontSize: 13, color: '#999', lineHeight: 1.6 }}>
                    Publish your first post from the <strong>Workspace</strong> tab. Your performance insights will
                    appear here once posts go live.
                  </div>
                </div>
              )}
            </>
          )}

          {!loading && !error && data?.has_data && (
            <>
              {(data.notices ?? []).map((n) => (
                <div
                  key={n.code + n.platform}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 14px',
                    marginBottom: 12,
                    borderRadius: 10,
                    background: '#fffbeb',
                    border: '1px solid #fde68a',
                    fontSize: 12.5,
                    color: '#92400e',
                    lineHeight: 1.5,
                  }}
                >
                  <span style={{ fontSize: 15 }}>{platformIcon[n.platform] ?? 'ℹ️'}</span>
                  <span>{n.message}</span>
                </div>
              ))}

              {/* Summary stats */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, marginBottom: 10 }}>
                {statCard(
                  'Impressions',
                  fmt(data.summary.total_impressions),
                  `${data.summary.total_posts} posts`,
                  '#111',
                  "Total number of times your posts were displayed in someone's feed — including repeat views by the same person"
                )}
                {statCard(
                  'Reach',
                  fmt(data.summary.total_reach),
                  undefined,
                  '#111',
                  'Number of unique people who saw at least one of your posts — unlike Impressions, each person is counted only once'
                )}
                {statCard(
                  'Engagement',
                  fmt(data.summary.total_likes + data.summary.total_comments + data.summary.total_shares),
                  undefined,
                  '#111',
                  'Total interactions on your posts — likes, comments, and shares combined'
                )}
                {statCard(
                  'Avg. Eng. Rate',
                  `${data.summary.avg_engagement_rate}%`,
                  undefined,
                  data.summary.avg_engagement_rate >= 3
                    ? '#16a34a'
                    : data.summary.avg_engagement_rate >= 1
                      ? '#d97706'
                      : '#C2185B',
                  "Engagements ÷ Impressions, expressed as a percentage. Above 3% is strong; 1–3% is average; below 1% suggests the content isn't resonating."
                )}
              </div>

              <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 80px' }}>
                  {statCard(
                    'Likes',
                    fmt(data.summary.total_likes),
                    undefined,
                    '#111',
                    'Total likes across all published posts in the selected time range'
                  )}
                </div>
                <div style={{ flex: '1 1 80px' }}>
                  {statCard(
                    'Comments',
                    fmt(data.summary.total_comments),
                    undefined,
                    '#111',
                    'Total comments received — a strong signal of audience interest and conversation'
                  )}
                </div>
                <div style={{ flex: '1 1 80px' }}>
                  {statCard(
                    'Shares',
                    fmt(data.summary.total_shares),
                    undefined,
                    '#111',
                    'Total shares — the highest-value action, as it extends your reach to new audiences organically'
                  )}
                </div>
                {(data.summary.total_saves ?? 0) > 0 && (
                  <div style={{ flex: '1 1 80px' }}>
                    {statCard(
                      'Saves',
                      fmt(data.summary.total_saves ?? 0),
                      undefined,
                      '#111',
                      'Times your posts were saved for later (Instagram) — a strong signal the content is worth coming back to'
                    )}
                  </div>
                )}
              </div>

              {/* Per-platform breakdown — LinkedIn excluded (no public API for engagement stats) */}
              {
                <div
                  style={{
                    background: '#fff',
                    borderRadius: 12,
                    border: '1px solid #edecea',
                    padding: '16px 18px',
                    marginBottom: 16,
                  }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#C2185B',
                      textTransform: 'uppercase',
                      letterSpacing: 0.8,
                      marginBottom: 12,
                    }}
                  >
                    By Platform
                  </div>
                  {Object.keys(data.by_platform).filter((pl) => pl !== 'linkedin').length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {Object.entries(data.by_platform)
                        .filter(([pl]) => pl !== 'linkedin')
                        .map(([pl, stats]) => (
                          <div key={pl} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <div
                              style={{
                                width: 32,
                                height: 32,
                                borderRadius: 8,
                                background: (PLATFORM_COLORS[pl] ?? '#666') + '18',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 16,
                                flexShrink: 0,
                              }}
                            >
                              {platformIcon[pl] ?? '🌐'}
                            </div>
                            <div style={{ flex: 1 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  marginBottom: 3,
                                }}
                              >
                                <span
                                  style={{ fontSize: 13, fontWeight: 700, color: '#111', textTransform: 'capitalize' }}
                                >
                                  {pl}
                                </span>
                                <span style={{ fontSize: 12, color: '#999' }}>
                                  {stats.posts} post{stats.posts !== 1 ? 's' : ''}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: '4px 14px', flexWrap: 'wrap' }}>
                                {platformMetricRows(stats).map(([l, v]) => (
                                  <div key={l}>
                                    <span style={{ fontSize: 11, color: '#bbb' }}>{l} </span>
                                    <span style={{ fontSize: 12, fontWeight: 700, color: '#374151' }}>{v}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: 12.5, color: '#bbb', textAlign: 'center', padding: '10px 0' }}>
                      Publish to Instagram, Facebook or TikTok to see your breakdown here.
                    </div>
                  )}
                </div>
              }

              {/* Per-account breakdown — shown once a brand has more than one connected account */}
              {(() => {
                const accounts = (data.by_account ?? []).filter((a) => a.platform !== 'linkedin');
                if (accounts.length < 2) return null;
                return (
                  <div
                    style={{
                      background: '#fff',
                      borderRadius: 12,
                      border: '1px solid #edecea',
                      padding: '16px 18px',
                      marginBottom: 16,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: '#C2185B',
                        textTransform: 'uppercase',
                        letterSpacing: 0.8,
                        marginBottom: 12,
                      }}
                    >
                      By Account
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {accounts.map((acc) => (
                        <div
                          key={`${acc.platform}:${acc.account_id ?? 'unattributed'}`}
                          style={{ display: 'flex', gap: 12 }}
                        >
                          <div
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 8,
                              background: (PLATFORM_COLORS[acc.platform] ?? '#666') + '18',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 16,
                              flexShrink: 0,
                            }}
                          >
                            {platformIcon[acc.platform] ?? '🌐'}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                                marginBottom: 3,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 13,
                                  fontWeight: 700,
                                  color: '#111',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {acc.account_name}
                                <span style={{ fontWeight: 500, color: '#bbb', textTransform: 'capitalize' }}>
                                  {' '}
                                  · {acc.platform}
                                </span>
                              </span>
                              <span style={{ fontSize: 12, color: '#999', flexShrink: 0 }}>
                                {acc.posts} post{acc.posts !== 1 ? 's' : ''}
                              </span>
                            </div>
                            {acc.posts > 0 ? (
                              <div style={{ display: 'flex', gap: '4px 14px', flexWrap: 'wrap' }}>
                                {platformMetricRows(acc).map(([l, v]) => (
                                  <div key={l}>
                                    <span style={{ fontSize: 11, color: '#bbb' }}>{l} </span>
                                    <span style={{ fontSize: 12, fontWeight: 700, color: '#374151' }}>{v}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div style={{ fontSize: 12, color: '#bbb' }}>No posts in this range</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* Calendar engagement intelligence */}
              {calPerf?.has_data && <CalPerfSection data={calPerf} />}

              {/* Top posts — LinkedIn excluded */}
              {data.top_posts.filter((p: PerformancePost) => p.platform !== 'linkedin').length > 0 && (
                <div
                  style={{ background: '#fff', borderRadius: 12, border: '1px solid #edecea', padding: '16px 18px' }}
                >
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#C2185B',
                      textTransform: 'uppercase',
                      letterSpacing: 0.8,
                      marginBottom: 12,
                    }}
                  >
                    Top Posts
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {data.top_posts
                      .filter((post: PerformancePost) => post.platform !== 'linkedin')
                      .map((post: PerformancePost) => (
                        <div key={post.draft_id}>
                          <div
                            onClick={() => setExpandedPost(expandedPost === post.draft_id ? null : post.draft_id)}
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: 10,
                              padding: '10px 12px',
                              borderRadius: 10,
                              border: '1px solid #f0eeec',
                              cursor: 'pointer',
                              background: expandedPost === post.draft_id ? '#fdf8fc' : '#fafaf8',
                            }}
                          >
                            {post.image_url || post.cover_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={post.image_url || post.cover_url || ''}
                                alt=""
                                style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
                              />
                            ) : (
                              <div
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: 7,
                                  background: (PLATFORM_COLORS[post.platform] ?? '#666') + '18',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: 14,
                                  flexShrink: 0,
                                }}
                              >
                                {platformIcon[post.platform] ?? '🌐'}
                              </div>
                            )}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  fontSize: 12.5,
                                  color: '#374151',
                                  lineHeight: 1.45,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {post.content_preview || '(No preview)'}
                              </div>
                              <div style={{ display: 'flex', gap: 12, marginTop: 5 }}>
                                {[
                                  ['👁', fmt(post.impressions)],
                                  ['❤️', fmt(post.likes)],
                                  ['💬', fmt(post.comments)],
                                  ['🔁', fmt(post.shares)],
                                  ...(post.saves ? [['🔖', fmt(post.saves)]] : []),
                                ].map(([ic, v]) => (
                                  <span key={ic as string} style={{ fontSize: 11.5, color: '#666' }}>
                                    {ic} {v}
                                  </span>
                                ))}
                                <span style={{ marginLeft: 'auto', fontSize: 11, color: '#C2185B', fontWeight: 700 }}>
                                  {post.engagement_rate != null ? `${post.engagement_rate}%` : '—'}
                                </span>
                              </div>
                            </div>
                          </div>
                          {expandedPost === post.draft_id && (
                            <div
                              style={{
                                padding: '10px 12px 12px',
                                background: '#fdf8fc',
                                borderRadius: '0 0 10px 10px',
                                border: '1px solid #f0eeec',
                                borderTop: 'none',
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 8,
                              }}
                            >
                              {[
                                ['Views', fmt(post.views)],
                                ['Reach', fmt(post.reach)],
                                ...(post.saves ? [['Saves', fmt(post.saves)]] : []),
                                ...(post.clicks ? [['Link Clicks', fmt(post.clicks)]] : []),
                                ['Engagement Rate', post.engagement_rate != null ? `${post.engagement_rate}%` : '—'],
                              ].map(([l, v]) => (
                                <div key={l as string} style={{ flex: '1 1 80px' }}>
                                  <div
                                    style={{
                                      fontSize: 10.5,
                                      color: '#bbb',
                                      textTransform: 'uppercase',
                                      letterSpacing: 0.4,
                                      marginBottom: 2,
                                    }}
                                  >
                                    {l}
                                  </div>
                                  <div style={{ fontSize: 15, fontWeight: 800, color: '#111' }}>{v}</div>
                                </div>
                              ))}
                              {post.post_url && (
                                <a
                                  href={post.post_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{
                                    flexBasis: '100%',
                                    fontSize: 12,
                                    fontWeight: 700,
                                    color: '#C2185B',
                                    textDecoration: 'none',
                                  }}
                                >
                                  View on {post.platform} ↗
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* ── ACCOUNTS VIEW ── */}
      {view === 'accounts' && (
        <>
          {accountLoading && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    style={{
                      height: 110,
                      borderRadius: 12,
                      background: 'linear-gradient(90deg, #f5f4f0 25%, #edecea 50%, #f5f4f0 75%)',
                      backgroundSize: '200% 100%',
                      animation: 'shimmer 1.5s infinite',
                    }}
                  />
                ))}
              </div>
            </div>
          )}

          {!accountLoading && accountError && (
            <div
              style={{
                background: '#fff',
                borderRadius: 12,
                border: '1px solid #edecea',
                padding: 24,
                textAlign: 'center',
              }}
            >
              <I n="chart" s={32} c="#e5e3df" />
              <div style={{ fontSize: 13, color: '#999', marginTop: 10 }}>
                Could not load account metrics. Please try again.
              </div>
            </div>
          )}

          {!accountLoading && !accountError && accountData && !accountData.has_data && (
            <div
              style={{
                background: '#fff',
                borderRadius: 12,
                border: '1px solid #edecea',
                padding: 28,
                textAlign: 'center',
              }}
            >
              <I n="chart" s={36} c="rgba(194,24,91,.25)" />
              <div style={{ fontSize: 14, fontWeight: 700, color: '#111', marginTop: 12, marginBottom: 6 }}>
                No connected accounts
              </div>
              <div style={{ fontSize: 13, color: '#999', lineHeight: 1.6 }}>
                Connect your social profiles in <strong>Settings</strong> to view account-level metrics.
              </div>
            </div>
          )}

          {!accountLoading && !accountError && accountData?.has_data && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {accountData.accounts
                .filter((acc: AccountMetricItem) => acc.network !== 'linkedin')
                .map((acc: AccountMetricItem) => (
                  <div
                    key={acc.account_id}
                    style={{
                      background: '#fff',
                      borderRadius: 12,
                      border: '1px solid #edecea',
                      padding: '16px 18px',
                    }}
                  >
                    {/* Account header */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                      <div
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: 9,
                          background: (PLATFORM_COLORS[acc.network] ?? '#666') + '18',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 18,
                          flexShrink: 0,
                        }}
                      >
                        {platformIcon[acc.network] ?? '🌐'}
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#111' }}>
                          {acc.page_name ?? acc.network}
                        </div>
                        <div style={{ fontSize: 11, color: '#bbb', textTransform: 'capitalize' }}>
                          {acc.category ?? acc.network}
                        </div>
                      </div>
                    </div>

                    {/* Follower stats — only show fields that aren't null */}
                    <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                      {[
                        ['Followers', acc.followers_count],
                        ...(acc.following_count != null ? [['Following', acc.following_count]] : []),
                        ...(acc.posts_count != null ? [['Posts', acc.posts_count]] : []),
                        ...(acc.platform_specific.total_likes_received != null
                          ? [['Total Likes', acc.platform_specific.total_likes_received]]
                          : []),
                      ].map(([l, v]) => (
                        <div key={l as string} style={{ background: '#fafaf8', borderRadius: 8, padding: '10px 14px' }}>
                          <div
                            style={{
                              fontSize: 10.5,
                              color: '#bbb',
                              textTransform: 'uppercase',
                              letterSpacing: 0.4,
                              marginBottom: 3,
                            }}
                          >
                            {l}
                          </div>
                          <div style={{ fontSize: 17, fontWeight: 800, color: '#111' }}>{fmt(v as number)}</div>
                        </div>
                      ))}
                    </div>

                    {/* Engagement over period */}
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: '#C2185B',
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        marginBottom: 8,
                      }}
                    >
                      Engagement · Last {days}d
                    </div>
                    {(() => {
                      const engagementEntries = acc.engagement
                        ? (
                            [
                              ['Views', acc.engagement.views],
                              ['Reach', acc.engagement.reach],
                              ['Profile Views', acc.engagement.profile_views],
                              ['Accounts Engaged', acc.engagement.accounts_engaged],
                              ['Likes', acc.engagement.likes],
                              ['Comments', acc.engagement.comments],
                              ['Shares', acc.engagement.shares],
                              ['Saves', acc.engagement.saves],
                              ['Post Engagements', acc.engagement.post_engagements],
                              ['Link Taps', acc.engagement.profile_link_taps],
                              ['New Follows', acc.engagement.new_follows],
                              ['Reposts', acc.engagement.reposts],
                              ['Quotes', acc.engagement.quotes],
                            ] as [string, number | null | undefined][]
                          ).filter(
                            ([l, v]) => v != null && (v > 0 || !['Reposts', 'Quotes', 'Saves', 'Link Taps'].includes(l))
                          )
                        : [];
                      return engagementEntries.length > 0 ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                          {engagementEntries.map(([l, v]) => (
                            <div key={l} style={{ minWidth: 60 }}>
                              <span style={{ fontSize: 11, color: '#bbb' }}>{l} </span>
                              <span style={{ fontSize: 12, fontWeight: 700, color: '#374151' }}>{fmt(v!)}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div
                          style={
                            acc.needs_reconnect
                              ? {
                                  fontSize: 12.5,
                                  color: '#92400e',
                                  background: '#fffbeb',
                                  border: '1px solid #fde68a',
                                  borderRadius: 8,
                                  padding: '8px 12px',
                                }
                              : { fontSize: 12, color: '#bbb', fontStyle: 'italic' }
                          }
                        >
                          {acc.engagement_note ??
                            PLATFORM_ENGAGEMENT_NOTE[acc.network] ??
                            'Engagement data unavailable for this period.'}
                        </div>
                      );
                    })()}

                    {/* Daily trend — Instagram reach / Facebook views, from the direct connection */}
                    {(acc.platform_specific.daily_reach?.length ?? 0) > 1 && (
                      <div style={{ marginTop: 14 }}>
                        <DailyBars
                          points={acc.platform_specific.daily_reach ?? []}
                          color={PLATFORM_COLORS[acc.network] ?? '#C2185B'}
                          label="Daily reach"
                        />
                      </div>
                    )}
                    {(acc.platform_specific.daily_views?.length ?? 0) > 1 && (
                      <div style={{ marginTop: 14 }}>
                        <DailyBars
                          points={acc.platform_specific.daily_views ?? []}
                          color={PLATFORM_COLORS[acc.network] ?? '#C2185B'}
                          label="Daily views"
                        />
                      </div>
                    )}

                    {/* TikTok — the account's best videos in this range */}
                    {(acc.platform_specific.recent_videos?.length ?? 0) > 0 && (
                      <div style={{ marginTop: 14 }}>
                        <div
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: '#C2185B',
                            textTransform: 'uppercase',
                            letterSpacing: 0.6,
                            marginBottom: 8,
                          }}
                        >
                          Top videos · Last {days}d
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {(acc.platform_specific.recent_videos ?? []).map((v) => (
                            <a
                              key={v.id}
                              href={v.share_url ?? undefined}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                padding: '8px 10px',
                                borderRadius: 10,
                                border: '1px solid #f0eeec',
                                background: '#fafaf8',
                                textDecoration: 'none',
                              }}
                            >
                              {v.cover_url ? (
                                <img
                                  src={v.cover_url}
                                  alt=""
                                  style={{ width: 36, height: 48, borderRadius: 6, objectFit: 'cover', flexShrink: 0 }}
                                />
                              ) : null}
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div
                                  style={{
                                    fontSize: 12.5,
                                    color: '#374151',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {v.title || '(No caption)'}
                                </div>
                                <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
                                  {[
                                    ['👁', fmt(v.views)],
                                    ['❤️', fmt(v.likes)],
                                    ['💬', fmt(v.comments)],
                                    ['🔁', fmt(v.shares)],
                                  ].map(([ic, n]) => (
                                    <span key={ic} style={{ fontSize: 11.5, color: '#666' }}>
                                      {ic} {n}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          )}
        </>
      )}
    </SubPage>
  );
};

const IntelPage = ({
  onJane,
  embedded,
  isMobile,
  onOpenSectionNav,
}: {
  onJane: () => void;
  embedded?: boolean;
  isMobile?: boolean;
  onOpenSectionNav?: () => void;
}) => {
  const [trends, setTrends] = useState<TrendsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    SocialMediaAgentService.getCalendarTrends()
      .then((res) => {
        if (res.status && res.responseData) {
          setTrends(res.responseData);
        } else setError(true);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  const typeBadge = (type: TrendKeyword['type']) => {
    if (type === 'rising')
      return (
        <span
          style={{
            fontSize: 10.5,
            fontWeight: 700,
            background: 'rgba(234,88,12,.1)',
            color: '#c2410c',
            borderRadius: 20,
            padding: '2px 8px',
          }}
        >
          🔥 Rising
        </span>
      );
    if (type === 'top')
      return (
        <span
          style={{
            fontSize: 10.5,
            fontWeight: 700,
            background: 'rgba(22,163,74,.1)',
            color: '#15803d',
            borderRadius: 20,
            padding: '2px 8px',
          }}
        >
          📈 Trending
        </span>
      );
    return null;
  };

  const content = (
    <>
      {loading && (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 40 }}>
          <div
            style={{
              width: 28,
              height: 28,
              border: '3px solid #edecea',
              borderTopColor: '#C2185B',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
            }}
          />
        </div>
      )}

      {!loading && error && (
        <div
          style={{
            background: '#fff',
            borderRadius: 12,
            border: '1px solid #edecea',
            padding: 28,
            textAlign: 'center',
          }}
        >
          <I n="globe" s={32} c="#e5e3df" />
          <div style={{ fontSize: 13, color: '#999', marginTop: 10 }}>Could not load trends. Please try again.</div>
        </div>
      )}

      {!loading && !error && trends && trends.keywords.length === 0 && (
        <div
          style={{
            background: '#fff',
            borderRadius: 12,
            border: '1px solid #edecea',
            padding: 28,
            textAlign: 'center',
          }}
        >
          <I n="globe" s={32} c="rgba(194,24,91,.25)" />
          <div style={{ fontSize: 13, color: '#999', marginTop: 10, lineHeight: 1.6 }}>
            No trend data available yet for your industry.
          </div>
        </div>
      )}

      {!loading && !error && trends && trends.keywords.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {trends.keywords.map((kw) => (
            <div
              key={kw.keyword}
              style={{ background: '#fff', borderRadius: 12, border: '1px solid #edecea', padding: '14px 16px' }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: 10,
                  marginBottom: 10,
                }}
              >
                <div style={{ fontSize: 13.5, fontWeight: 700, color: '#111', textTransform: 'capitalize' }}>
                  {kw.keyword}
                </div>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  {typeBadge(kw.type)}
                  {kw.source === 'google_trends' ? (
                    <span
                      style={{
                        fontSize: 10.5,
                        color: '#999',
                        background: '#f5f4f0',
                        borderRadius: 20,
                        padding: '2px 8px',
                      }}
                    >
                      via Google Trends
                    </span>
                  ) : (
                    <span
                      style={{
                        fontSize: 10.5,
                        color: '#bbb',
                        background: '#f5f4f0',
                        borderRadius: 20,
                        padding: '2px 8px',
                      }}
                    >
                      Industry keyword
                    </span>
                  )}
                </div>
              </div>
              {/* Score bar */}
              <div style={{ marginBottom: kw.type === 'rising' ? 6 : 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#999' }}>
                    Trend score
                    <BrandTooltip
                      title="A 0–100 score reflecting how much search interest this keyword is getting right now relative to its peak. 100 = peak popularity. Sourced from Google Trends."
                      arrow
                      placement="right"
                    >
                      <span style={{ display: 'inline-flex', cursor: 'help' }}>
                        <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="#ccc" strokeWidth="2">
                          <circle cx="12" cy="12" r="10" />
                          <path d="M12 16v-4M12 8h.01" />
                        </svg>
                      </span>
                    </BrandTooltip>
                  </span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#333' }}>{kw.trend_score.toFixed(0)}</span>
                </div>
                <div style={{ height: 5, borderRadius: 4, background: '#f0eeeb' }}>
                  <div
                    style={{
                      height: '100%',
                      borderRadius: 4,
                      width: `${kw.trend_score}%`,
                      background: kw.type === 'rising' ? '#C2185B' : '#aaa',
                    }}
                  />
                </div>
              </div>
              {kw.type === 'rising' && (
                <div style={{ fontSize: 12, color: '#c2410c', fontWeight: 600 }}>
                  +{kw.growth_rate.toFixed(0)}% on Google
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );

  if (embedded) return content;

  return (
    <SubPage
      title="Market Intel"
      section="Performance"
      icon="globe"
      desc={
        trends
          ? `Trending in ${trends.industry.charAt(0).toUpperCase() + trends.industry.slice(1)}`
          : 'Industry keyword trends powered by Google'
      }
      onJane={onJane}
      isMobile={isMobile}
      onOpenSectionNav={onOpenSectionNav}
    >
      {content}
    </SubPage>
  );
};

/* ── Playbook helpers ────────────────────────────────────────────────────── */
const pbTgl = <T,>(arr: T[], set: (v: T[]) => void, val: T) =>
  set(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);

const isValidHexColor = (v: string) => /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(v);

const PbInput = ({
  value,
  onChange,
  placeholder,
  textarea,
  onKeyDown,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  textarea?: boolean;
  onKeyDown?: (e: React.KeyboardEvent) => void;
}) => {
  const base: React.CSSProperties = {
    width: '100%',
    padding: '8px 11px',
    borderRadius: 8,
    border: '1.5px solid #e5e3df',
    fontSize: 13,
    fontFamily: 'var(--wf)',
    outline: 'none',
    background: '#fafaf8',
    color: '#111',
    resize: 'vertical',
  };
  return textarea ? (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={3}
      style={base}
      onKeyDown={onKeyDown}
    />
  ) : (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      style={base}
      onKeyDown={onKeyDown}
    />
  );
};

/** A list field: type an item and press Enter (or a comma) to add it as a
 * chip; paste a comma list to add several; × or Backspace removes one. The
 * old comma-separated text box re-split on every keystroke, which swallowed
 * commas and spaces as they were typed ("fast delivery" became "fastdelivery"). */
const PbListInput = ({
  value,
  onChange,
  placeholder,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
}) => {
  const [draft, setDraft] = useState('');
  const add = (raw: string) => {
    const items = raw
      .split(/[,\n]/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (!items.length) return;
    const seen = new Set(value.map((v) => v.toLowerCase()));
    const next = [...value];
    for (const item of items) {
      if (!seen.has(item.toLowerCase())) {
        seen.add(item.toLowerCase());
        next.push(item);
      }
    }
    onChange(next);
  };
  return (
    <div
      className="pb-list-input"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 6,
        padding: '6px 8px',
        borderRadius: 8,
        border: '1.5px solid #e5e3df',
        background: '#fafaf8',
        minHeight: 38,
        cursor: 'text',
      }}
      onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus()}
    >
      {value.map((item, i) => (
        <span
          key={`${item}-${i}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '3px 4px 3px 10px',
            borderRadius: 999,
            background: 'rgba(194,24,91,.08)',
            color: '#8E1545',
            fontSize: 12.5,
            fontWeight: 600,
            maxWidth: '100%',
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item}</span>
          <button
            type="button"
            aria-label={`Remove ${item}`}
            onClick={(e) => {
              e.stopPropagation();
              onChange(value.filter((_, j) => j !== i));
            }}
            style={{
              border: 'none',
              background: 'none',
              color: '#C2185B',
              cursor: 'pointer',
              fontSize: 14,
              lineHeight: 1,
              padding: '0 4px',
            }}
          >
            ×
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => {
          const v = e.target.value;
          if (v.includes(',')) {
            add(v);
            setDraft('');
          } else {
            setDraft(v);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            add(draft);
            setDraft('');
          } else if (e.key === 'Backspace' && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => {
          if (draft.trim()) {
            add(draft);
            setDraft('');
          }
        }}
        placeholder={value.length ? 'Add another…' : placeholder}
        style={{
          flex: '1 1 160px',
          minWidth: 120,
          border: 'none',
          outline: 'none',
          background: 'transparent',
          fontSize: 13,
          fontFamily: 'var(--wf)',
          color: '#111',
          padding: '4px 2px',
        }}
      />
    </div>
  );
};

const PbChip = ({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) => (
  <button
    onClick={onClick}
    style={{
      padding: '5px 13px',
      borderRadius: 20,
      border: `1.5px solid ${active ? '#C2185B' : '#e5e3df'}`,
      background: active ? '#fdf0f6' : '#fff',
      color: active ? '#C2185B' : '#555',
      fontSize: 12.5,
      fontWeight: active ? 700 : 500,
      cursor: 'pointer',
      fontFamily: 'var(--wf)',
    }}
  >
    {label}
  </button>
);

const PlaybookStyleCard = ({
  s,
  from,
  to,
}: {
  s: { name: string; description: string; image: string; gradient: [string, string] };
  from: string;
  to: string;
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <div style={{ borderRadius: 10, overflow: 'hidden', border: '1.5px solid #f0ede8', width: 140 }}>
      <div style={{ height: 80, position: 'relative', overflow: 'hidden' }}>
        {!imgFailed ? (
          <img
            src={s.image}
            alt={s.name}
            onError={() => setImgFailed(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        ) : (
          <div style={{ width: '100%', height: '100%', background: `linear-gradient(135deg, ${from}, ${to})` }} />
        )}
      </div>
      <div style={{ padding: '6px 8px' }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#111' }}>{s.name}</div>
        <div style={{ fontSize: 10.5, color: '#888', marginTop: 2, lineHeight: 1.3 }}>{s.description}</div>
      </div>
    </div>
  );
};

/** Read-mode powers for every Playbook row: open the editor right at a
 * field, and hide the ones that are still empty. */
const PbEditContext = React.createContext<{
  onEdit?: (label: string) => void;
  onEditSection?: (section: string) => void;
  hideEmpty: boolean;
}>({
  hideEmpty: false,
});

const PbSection = ({ title, children }: { title: string; children: ReactNode }) => {
  const { hideEmpty, onEditSection } = React.useContext(PbEditContext);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const [isEmpty, setIsEmpty] = React.useState(false);
  React.useLayoutEffect(() => {
    setIsEmpty(hideEmpty && !!bodyRef.current && bodyRef.current.childElementCount === 0);
  });
  return (
    <div
      id={pbSectionId(title)}
      style={{
        background: '#fff',
        borderRadius: 12,
        border: '1px solid #edecea',
        padding: isEmpty ? '11px 18px' : '16px 18px',
        marginBottom: 10,
        scrollMarginTop: 84,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: isEmpty ? 0 : 12 }}>
        <h3
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: '#C2185B',
            textTransform: 'uppercase',
            letterSpacing: 0.8,
            margin: 0,
          }}
        >
          {title}
        </h3>
        {isEmpty && (
          <>
            <span style={{ fontSize: 12, color: '#aaa' }}>Nothing added here yet</span>
            {onEditSection && (
              <button
                type="button"
                onClick={() => onEditSection(title)}
                style={{
                  marginLeft: 'auto',
                  border: '1px dashed #e3c4d1',
                  background: '#fdf6f9',
                  color: '#C2185B',
                  borderRadius: 8,
                  padding: '3px 10px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontFamily: 'var(--wf)',
                }}
              >
                + Add
              </button>
            )}
          </>
        )}
      </div>
      <div ref={bodyRef}>{children}</div>
      {!isEmpty && <PbSectionPowers title={title} />}
    </div>
  );
};

/** What each Playbook setting powers (from /brand-profile/health). */
const PbUsedInContext = React.createContext<{
  usedIn: Record<string, string[]>;
  sections: Record<string, string[]>;
  /** Row label -> where its current value came from, while it still holds what the website gave it. */
  sources?: Record<string, 'website' | 'guess'>;
}>({ usedIn: {}, sections: {} });

// Playbook row labels for the fields Website → Playbook can fill.
const PB_SOURCE_LABELS: Record<string, string> = {
  brand_name: 'Brand name',
  industry: 'Industry',
  website: 'Website',
  product_description: 'Description',
  tagline: 'Tagline',
  key_products_services: 'Key products / services',
  price_range: 'Price range',
  unique_selling_proposition: 'What makes you different',
  customer_pain_points: 'Customer pain points',
  customer_needs: 'Customer needs',
  why_customers_choose_us: 'Why customers choose you',
  common_questions: 'Common questions customers ask',
};

const pbNorm = (v: unknown): string =>
  JSON.stringify(
    Array.isArray(v)
      ? [...v].map((x) => String(x).trim().toLowerCase()).sort()
      : String(v ?? '')
          .trim()
          .toLowerCase()
  );

/** Which rows still show what the website gave them: once the owner edits one, it's theirs. */
const playbookSources = (profile: BrandProfileData | null): Record<string, 'website' | 'guess'> => {
  const out: Record<string, 'website' | 'guess'> = {};
  for (const [key, src] of Object.entries(profile?.field_sources ?? {})) {
    const label = PB_SOURCE_LABELS[key];
    if (!label || src.source !== 'website') continue;
    if (pbNorm(src.value) !== pbNorm((profile as Record<string, unknown>)[key])) continue;
    out[label] = src.basis === 'inferred' ? 'guess' : 'website';
  }
  return out;
};

const PbSourceTag = ({ label }: { label: string }) => {
  const source = React.useContext(PbUsedInContext).sources?.[label];
  if (!source) return null;
  const guess = source === 'guess';
  return (
    <span
      title={guess ? "Jane's reading of your website — edit it if it's not quite right" : 'Taken from your website'}
      style={{
        marginLeft: 6,
        padding: '1px 7px',
        borderRadius: 999,
        fontSize: 9.5,
        fontWeight: 700,
        letterSpacing: 0,
        textTransform: 'none',
        background: guess ? '#FFFBEB' : '#ECFDF5',
        color: guess ? '#92400E' : '#047857',
      }}
    >
      {guess ? "Jane's guess" : 'From your website'}
    </span>
  );
};

const PbUsedIn = ({ label }: { label: string }) => {
  const usedIn = React.useContext(PbUsedInContext).usedIn[label];
  if (!usedIn?.length) return null;
  return <div style={{ fontSize: 10.5, color: '#b3b0aa', marginTop: 3 }}>Used in: {usedIn.join(' · ')}</div>;
};

// Settings that sit in a labelled <PbRow> show their own "Used in" line. The
// rest (colour pickers, chips, uploads…) are listed in their section's footer.
// Keep in step with the PbRow labels on the Playbook page.
const PB_ROW_LABELS = new Set([
  'Brand name',
  'Industry',
  'Website',
  'Description',
  'Tagline',
  'Key products / services',
  'Price range',
  'What makes you different',
  'Business stage',
  'Current business priorities',
  'Voice sample',
  'Customer pain points',
  'Customer needs',
  'Common objections',
  'Why customers choose you',
  'Common questions customers ask',
  'Words/phrases to avoid',
  'Default link',
]);

/** Section footer: what the section's non-row settings power. */
const PbSectionPowers = ({ title }: { title: string }) => {
  const { usedIn, sections } = React.useContext(PbUsedInContext);
  const labels = (sections[title] ?? []).filter((l) => !PB_ROW_LABELS.has(l) && usedIn[l]?.length);
  if (labels.length === 0) return null;
  return (
    <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px dashed #edecea', fontSize: 10.5, color: '#a8a49d' }}>
      {labels.map((l) => (
        <div key={l}>
          {l} — used in: {usedIn[l].join(' · ')}
        </div>
      ))}
    </div>
  );
};

const PbRow = ({
  label,
  value,
  editing,
  input,
  tooltip,
}: {
  label: string;
  value?: string | string[];
  editing: boolean;
  input: ReactNode;
  tooltip?: string;
}) => {
  const { onEdit, hideEmpty } = React.useContext(PbEditContext);
  const empty = Array.isArray(value) ? value.length === 0 : !value;
  if (!editing && empty && hideEmpty) return null;
  const shown = Array.isArray(value) ? value.join(', ') : value;
  return (
    <div data-pb-label={label} className="pb-row" style={{ marginBottom: 12, scrollMarginTop: 90 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          fontSize: 11,
          fontWeight: 600,
          color: '#999',
          textTransform: 'uppercase',
          letterSpacing: 0.5,
          marginBottom: 4,
        }}
      >
        {label}
        {!editing && <PbSourceTag label={label} />}
        {tooltip && (
          <BrandTooltip title={tooltip} arrow placement="right">
            <span style={{ display: 'inline-flex', cursor: 'help', textTransform: 'none' }}>
              <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#bbb" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4M12 8h.01" />
              </svg>
            </span>
          </BrandTooltip>
        )}
        {!editing && !empty && onEdit && (
          <button
            type="button"
            className="pb-row-edit"
            onClick={() => onEdit(label)}
            aria-label={`Edit ${label}`}
            style={{
              marginLeft: 4,
              border: 'none',
              background: 'none',
              padding: '0 4px',
              color: '#C2185B',
              fontSize: 11,
              fontWeight: 700,
              cursor: 'pointer',
              textTransform: 'none',
              letterSpacing: 0,
              fontFamily: 'var(--wf)',
            }}
          >
            Edit
          </button>
        )}
      </div>
      {editing ? (
        input
      ) : empty ? (
        onEdit ? (
          <button
            type="button"
            onClick={() => onEdit(label)}
            style={{
              border: '1px dashed #e3c4d1',
              background: '#fdf6f9',
              color: '#C2185B',
              borderRadius: 8,
              padding: '4px 10px',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: 'var(--wf)',
            }}
          >
            + Add {label.toLowerCase()}
          </button>
        ) : (
          <div style={{ fontSize: 13, color: '#bbb' }}>—</div>
        )
      ) : (
        <div
          style={{
            fontSize: 13,
            color: Array.isArray(value) ? '#374151' : '#111',
            fontWeight: Array.isArray(value) ? 400 : 500,
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
          }}
        >
          {shown}
        </div>
      )}
      <PbUsedIn label={label} />
    </div>
  );
};

// Approval modes. Onboarding saved review/auto/hybrid; older Playbook saves
// used the labels themselves — normalizeApproval reads both.
const APPROVAL_OPTIONS = [
  { value: 'review', label: 'Review first', desc: 'Every post waits in Drafts for you to approve.' },
  {
    value: 'auto',
    label: 'Auto-publish',
    desc: 'Posts the Auto tab creates on its own are scheduled at your posting time without review. Posts you create yourself still wait as drafts.',
  },
  {
    value: 'hybrid',
    label: 'Hybrid',
    desc: 'Recurring Auto-tab posts publish on schedule; anything you create yourself (campaigns, one-offs) waits for review.',
  },
];
const normalizeApproval = (v?: string): string => {
  const s = (v ?? '').trim().toLowerCase();
  if (s === 'auto' || s === 'auto-publish' || s === 'auto publish') return 'auto';
  if (s === 'hybrid') return 'hybrid';
  if (s === 'review' || s === 'review first' || s === 'review before publishing') return 'review';
  return '';
};
const approvalLabel = (v?: string): string =>
  APPROVAL_OPTIONS.find((a) => a.value === normalizeApproval(v))?.label ?? v ?? '';

const TONE_PLATFORM_LABELS: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  twitter: 'X (Twitter)',
  tiktok: 'TikTok',
};

// A fitting example for each platform's tone box (they all said "professional
// and insightful", an odd suggestion for Instagram or TikTok).
const TONE_EXAMPLES: Record<string, string> = {
  instagram: 'e.g. playful, warm and visual',
  facebook: 'e.g. friendly and conversational',
  linkedin: 'e.g. professional and insightful',
  twitter: 'e.g. punchy and witty',
  tiktok: 'e.g. casual, energetic, trend-aware',
};

// Same slot labels onboarding saves; the backend maps each to a local posting hour.
const POSTING_TIME_SLOTS = [
  'Early Morning (6-9am)',
  'Late Morning (9am-12pm)',
  'Afternoon (12-4pm)',
  'Evening (4-8pm)',
  'Night (8pm-12am)',
];
const POSTING_TIME_MODES = [
  { value: 'ai', label: 'Best times for each platform' },
  { value: 'general', label: 'My preferred times' },
  { value: 'custom', label: 'Different times per platform' },
];
const slotsOf = (v?: string): string[] =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
const toggleSlot = (v: string | undefined, slot: string): string => {
  const current = slotsOf(v);
  const next = current.includes(slot) ? current.filter((s) => s !== slot) : [...current, slot];
  return next.length ? `${next.join(',')},` : '';
};
const describePostingTimes = (mode?: string, prefs?: Record<string, string>): string => {
  if (mode === 'general' && slotsOf(prefs?.general).length) return slotsOf(prefs?.general).join(' · ');
  if (mode === 'custom') {
    const parts = Object.entries(TONE_PLATFORM_LABELS)
      .filter(([pl]) => slotsOf(prefs?.[pl]).length)
      .map(([pl, label]) => `${label}: ${slotsOf(prefs?.[pl]).join(', ')}`);
    if (parts.length) return parts.join(' · ');
  }
  return 'Best times for each platform';
};

const PlaybookPage = ({
  onJane,
  profile,
  onProfileUpdate,
  isMobile,
  onOpenSectionNav,
}: {
  onJane: () => void;
  profile: BrandProfileData | null;
  onProfileUpdate: (p: BrandProfileData) => void;
  isMobile?: boolean;
  onOpenSectionNav?: () => void;
}) => {
  const { flags: features } = useFeatures();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Visual Styles — Ads: fetched once, read-only (format choice is a per-campaign
  // retrieval decision, not a standing brand preference like organic's style_selections).
  const [adFormats, setAdFormats] = useState<AdFormat[]>([]);
  useEffect(() => {
    CampaignService.getAdFormats()
      .then((res) => setAdFormats(res.formats))
      .catch(() => setAdFormats([]));
  }, []);

  // editable state
  const [brandName, setBrandName] = useState('');
  const [industry, setIndustry] = useState('');
  const [website, setWebsite] = useState('');
  const [description, setDescription] = useState('');
  // Playbook strength + the "used in" map; re-read whenever the saved profile changes.
  const [health, setHealth] = useState<PlaybookHealthData | null>(null);
  useEffect(() => {
    BrandProfileService.getHealth().then(setHealth);
  }, [profile]);
  const [tagline, setTagline] = useState('');
  const [keyProducts, setKeyProducts] = useState<string[]>([]);
  const [sameToneEverywhere, setSameToneEverywhere] = useState(true);
  const [platformTones, setPlatformTones] = useState<Record<string, string>>({});
  const [postingTimeMode, setPostingTimeMode] = useState('');
  const [postingTimePrefs, setPostingTimePrefs] = useState<Record<string, string>>({});
  // Business Details
  const [priceRange, setPriceRange] = useState('');
  const [usp, setUsp] = useState('');
  const [businessStage, setBusinessStage] = useState('');
  const [businessPriorities, setBusinessPriorities] = useState<string[]>([]);
  const [voiceSample, setVoiceSample] = useState('');
  const [voiceTraits, setVoiceTraits] = useState('');
  const [colors, setColors] = useState<string[]>([]);
  const [newColor, setNewColor] = useState('#CD1B78');
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [pillars, setPillars] = useState<string[]>([]);
  const [newPillar, setNewPillar] = useState('');
  const [keyDates, setKeyDates] = useState<BrandKeyDate[]>([]);
  const [newKeyDate, setNewKeyDate] = useState('');
  const [newKeyDateLabel, setNewKeyDateLabel] = useState('');
  const [formats, setFormats] = useState<string[]>([]);
  const [avoidTopics, setAvoidTopics] = useState('');
  const [bannedWords, setBannedWords] = useState('');
  const [emojiUsage, setEmojiUsage] = useState('');
  const [maxHash, setMaxHash] = useState('');
  const [compliance, setCompliance] = useState('');
  const [ctaStyles, setCtaStyles] = useState<string[]>([]);
  const [defaultLink, setDefaultLink] = useState('');
  const [customCta, setCustomCta] = useState('');
  const [audienceAge, setAudienceAge] = useState<string[]>([]);
  const [primaryGoal, setPrimaryGoal] = useState('');
  const [targetPlatforms, setTargetPlatforms] = useState<string[]>([]);
  const [idealCustomerProfile, setIdealCustomerProfile] = useState('');
  // Target Customer Detail — additive to idealCustomerProfile above
  const [customerGender, setCustomerGender] = useState('');
  const [customerLocation, setCustomerLocation] = useState('');
  const [customerOccupation, setCustomerOccupation] = useState('');
  const [customerIncomeLevel, setCustomerIncomeLevel] = useState('');
  const [customerInterests, setCustomerInterests] = useState<string[]>([]);
  const [customerPainPoints, setCustomerPainPoints] = useState<string[]>([]);
  const [customerNeeds, setCustomerNeeds] = useState<string[]>([]);
  const [customerObjections, setCustomerObjections] = useState<string[]>([]);
  const [whyChooseUs, setWhyChooseUs] = useState('');
  // Real, verifiable evidence only — distinct from the belief-about-customers
  // fields above. See BrandProfileService.ts's proof_points for why.
  const [proofPoints, setProofPoints] = useState<string[]>([]);
  // URI Content Calendar Generation addendum §1-4 — customer psychology
  // fields with no prior slot, distinct from pain points/needs/objections above
  const [customerDesires, setCustomerDesires] = useState<string[]>([]);
  const [customerFears, setCustomerFears] = useState<string[]>([]);
  const [customerFrustrations, setCustomerFrustrations] = useState<string[]>([]);
  const [customerAspirations, setCustomerAspirations] = useState<string[]>([]);
  const [customerHesitations, setCustomerHesitations] = useState<string[]>([]);
  const [commonQuestions, setCommonQuestions] = useState<string[]>([]);
  const [buyingTriggers, setBuyingTriggers] = useState<string[]>([]);
  const [wordsToAvoid, setWordsToAvoid] = useState<string[]>([]);
  const [competitors, setCompetitors] = useState(['', '', '']);
  const [languages, setLanguages] = useState<string[]>([]);
  const [region, setRegion] = useState<string[]>([]);
  const [cadence, setCadence] = useState('');
  const [approval, setApproval] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoPosition, setLogoPosition] = useState('bottom_right');
  const [logoSize, setLogoSize] = useState<'small' | 'medium' | 'large'>('small');
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState('');
  const logoInputRef = useRef<HTMLInputElement>(null);
  // These three hold whichever tab (activeStyleTab) is currently being
  // edited — 'default' loads/saves the flat fields exactly as before;
  // any other key loads/saves that platform's slot in the *_by_platform
  // maps instead. Switching tabs swaps what's in these three, via
  // loadStyleTab below — the picker component itself (StylePickerGallery)
  // and its change handlers don't need to know a platform dimension
  // exists at all.
  const [styleSelections, setStyleSelections] = useState<string[]>([]);
  const [selectedCustomGuides, setSelectedCustomGuides] = useState<string[]>([]);
  const [selectedCustomGuidesV2, setSelectedCustomGuidesV2] = useState<string[]>([]);
  const [activeStyleTab, setActiveStyleTab] = useState<string>('default');
  const [fontStyle, setFontStyle] = useState<string>('');
  const [primaryFont, setPrimaryFont] = useState<string>('');
  const [secondaryFont, setSecondaryFont] = useState<string>('');
  // Custom font upload is per-slot — primary (headlines) and secondary (body) each
  // keep their OWN gallery of uploaded fonts (a new upload adds to it, never
  // discards a prior one), plus which one (if any) is selected. Empty selected-url
  // means this slot uses its library font (primaryFont/secondaryFont above) instead.
  const [primaryCustomFonts, setPrimaryCustomFonts] = useState<CustomFontEntry[]>([]);
  const [primaryCustomFontSelectedUrl, setPrimaryCustomFontSelectedUrl] = useState('');
  const [secondaryCustomFonts, setSecondaryCustomFonts] = useState<CustomFontEntry[]>([]);
  const [secondaryCustomFontSelectedUrl, setSecondaryCustomFontSelectedUrl] = useState('');

  // Read-only preview of whichever custom guides (V1/V2) are currently saved on
  // the profile — the profile only stores guide IDs, so the full guide objects
  // (name, thumbnail, style summary) need a separate fetch to actually render.
  const [previewGuidesV1, setPreviewGuidesV1] = useState<CustomVisualGuide[]>([]);
  const [previewGuidesV2, setPreviewGuidesV2] = useState<CustomVisualGuideV2[]>([]);

  useEffect(() => {
    const v1Ids = profile?.selected_custom_guides ?? [];
    if (v1Ids.length === 0) {
      setPreviewGuidesV1([]);
      return;
    }
    CustomVisualGuideService.getUserGuides('active')
      .then((res) => {
        if (res.status && res.responseData) {
          setPreviewGuidesV1(res.responseData.guides.filter((g) => v1Ids.includes(g.id)));
        }
      })
      .catch(() => setPreviewGuidesV1([]));
  }, [profile?.selected_custom_guides]);

  useEffect(() => {
    const v2Ids = profile?.selected_custom_guides_v2 ?? [];
    if (v2Ids.length === 0) {
      setPreviewGuidesV2([]);
      return;
    }
    CustomVisualGuideV2Service.getUserGuidesV2('active')
      .then((res) => {
        if (res.status && res.responseData) {
          const list = Array.isArray(res.responseData) ? res.responseData : [];
          setPreviewGuidesV2(list.filter((g) => v2Ids.includes(g.id)));
        }
      })
      .catch(() => setPreviewGuidesV2([]));
  }, [profile?.selected_custom_guides_v2]);

  // Sync logo position when profile changes (e.g., after save/refresh)
  useEffect(() => {
    if (profile?.logo_position) {
      setLogoPosition(profile.logo_position);
    }
  }, [profile?.logo_position]);

  // Sync logo size when profile changes (e.g., after save/refresh)
  useEffect(() => {
    if (profile?.logo_size) {
      setLogoSize(profile.logo_size as 'small' | 'medium' | 'large');
    }
  }, [profile?.logo_size]);

  // Loads whichever tab's saved data into the three visible state vars —
  // 'default' reads the flat fields, any platform key reads that platform's
  // slot in the *_by_platform maps (empty/unset reads as "no override yet",
  // not an error). Called on tab switch and when entering edit mode.
  const loadStyleTab = (tabKey: string, src?: BrandProfileData | null) => {
    const p2 = src ?? profile;
    if (tabKey === 'default') {
      setStyleSelections([...(p2?.style_selections ?? [])]);
      setSelectedCustomGuides(p2?.selected_custom_guides ?? []);
      setSelectedCustomGuidesV2(p2?.selected_custom_guides_v2 ?? []);
    } else {
      setStyleSelections([...(p2?.style_selections_by_platform?.[tabKey] ?? [])]);
      setSelectedCustomGuides(p2?.selected_custom_guides_by_platform?.[tabKey] ?? []);
      setSelectedCustomGuidesV2(p2?.selected_custom_guides_v2_by_platform?.[tabKey] ?? []);
    }
  };

  const handleStyleTabSwitch = (tabKey: string) => {
    setActiveStyleTab(tabKey);
    loadStyleTab(tabKey);
  };

  // Auto-save custom guide selections — writes to the flat fields when the
  // Default tab is active (unchanged behaviour), or into that platform's
  // slot in the *_by_platform maps otherwise. Either way this is a full
  // profile object (built from ...profile), so BrandProfileService.save
  // round-trips every other field back unchanged — only the tab actually
  // being edited's own fields carry a real change.
  const handleCustomGuideChange = async (guideIds: string[]) => {
    setSelectedCustomGuides(guideIds);
    if (!profile) return;

    const isDefault = activeStyleTab === 'default';
    const updatedProfile: BrandProfileData = isDefault
      ? { ...profile, selected_custom_guides: guideIds, style_rotation_index: 0 }
      : {
          ...profile,
          selected_custom_guides_by_platform: {
            ...(profile.selected_custom_guides_by_platform ?? {}),
            [activeStyleTab]: guideIds,
          },
          style_rotation_index_by_platform: {
            ...(profile.style_rotation_index_by_platform ?? {}),
            [activeStyleTab]: 0,
          },
        };
    try {
      const response = await BrandProfileService.save(updatedProfile);
      if (response.status) {
        onProfileUpdate(updatedProfile);
        console.log(`🎨 Custom guides auto-saved [${activeStyleTab}]:`, guideIds);
      } else {
        console.error('🎨 Auto-save failed:', response);
      }
    } catch (error) {
      console.error('🎨 Error auto-saving custom guides:', error);
    }
  };

  // Auto-save library style selections — mirrors handleCustomGuideChange below
  // exactly. Added because style_selections was the one visual-style field with
  // NO auto-save: it only ever persisted via the main Save button, which also
  // calls setEditing(false) on success — so switching tabs (handleStyleTabSwitch
  // calls loadStyleTab, which overwrites this same shared styleSelections state
  // from `profile`) silently discarded whatever was picked-but-not-yet-saved for
  // the tab being left. Live-reported: "I have to click save, then click edit
  // before picking another platform, otherwise the previous one doesn't save."
  // Auto-saving on every pick, same as the two custom-guide handlers already do,
  // means `profile` is always current by the time a tab switch happens.
  const handleStyleSelectionChange = async (slugs: string[]) => {
    setStyleSelections(slugs);
    if (!profile) return;

    const isDefault = activeStyleTab === 'default';
    const updatedProfile: BrandProfileData = isDefault
      ? {
          ...profile,
          style_selections: slugs,
          style_prompt_fragments: slugs.map((slug) => getStyle(slug)?.promptFragment ?? ''),
          style_rotation_index: 0,
        }
      : {
          ...profile,
          style_selections_by_platform: {
            ...(profile.style_selections_by_platform ?? {}),
            [activeStyleTab]: slugs,
          },
          style_rotation_index_by_platform: {
            ...(profile.style_rotation_index_by_platform ?? {}),
            [activeStyleTab]: 0,
          },
        };
    try {
      const response = await BrandProfileService.save(updatedProfile);
      if (response.status) {
        onProfileUpdate(response.responseData ?? updatedProfile);
        console.log(`🎨 Style selections auto-saved [${activeStyleTab}]:`, slugs);
      } else {
        console.error('🎨 Style selection auto-save failed:', response);
      }
    } catch (error) {
      console.error('🎨 Error auto-saving style selections:', error);
    }
  };

  // Auto-save the Visual Styles — Ads selection — same idea as
  // handleStyleSelectionChange above, but flat (no per-platform tabs; a format
  // choice isn't platform-specific the way an organic image style is) and
  // capped at 3 to match that section's own selection limit.
  const handleAdFormatToggle = async (formatId: string) => {
    if (!profile) return;
    const current = profile.ad_format_selections ?? [];
    const next = current.includes(formatId)
      ? current.filter((id) => id !== formatId)
      : current.length >= 3
        ? current
        : [...current, formatId];
    if (next === current) return;
    const updatedProfile: BrandProfileData = { ...profile, ad_format_selections: next, ad_format_rotation_index: 0 };
    try {
      const response = await BrandProfileService.save(updatedProfile);
      onProfileUpdate(response.responseData ?? updatedProfile);
    } catch (error) {
      console.error('Ad format selection auto-save failed:', error);
    }
  };

  // Auto-save V2 custom guide selections — mirrors handleCustomGuideChange
  // (V1) above, same tab-aware save target.
  const handleCustomGuideV2Change = async (guideIds: string[]) => {
    setSelectedCustomGuidesV2(guideIds);
    if (!profile) return;

    const isDefault = activeStyleTab === 'default';
    const updatedProfile: BrandProfileData = isDefault
      ? { ...profile, selected_custom_guides_v2: guideIds, style_rotation_index: 0 }
      : {
          ...profile,
          selected_custom_guides_v2_by_platform: {
            ...(profile.selected_custom_guides_v2_by_platform ?? {}),
            [activeStyleTab]: guideIds,
          },
          style_rotation_index_by_platform: {
            ...(profile.style_rotation_index_by_platform ?? {}),
            [activeStyleTab]: 0,
          },
        };
    try {
      const response = await BrandProfileService.save(updatedProfile);
      if (response.status) {
        onProfileUpdate(updatedProfile);
        console.log(`🎨 V2 custom guides auto-saved [${activeStyleTab}]:`, guideIds);
      } else {
        console.error('🎨 V2 auto-save failed:', response);
      }
    } catch (error) {
      console.error('🎨 Error auto-saving V2 custom guides:', error);
    }
  };

  // "Go to field" from the Playbook strength cards: open the editor (Business
  // Pulse has its own always-on editor) and bring the section into view.
  const jumpToSection = (section: string) => {
    if (section !== 'Business Pulse' && !editing) startEdit();
    setTimeout(() => {
      const el = document.getElementById(pbSectionId(section));
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.animate(
        [
          { boxShadow: '0 0 0 3px rgba(194,24,91,.55)' },
          { boxShadow: '0 0 0 3px rgba(194,24,91,.55)', offset: 0.6 },
          { boxShadow: '0 0 0 0 rgba(194,24,91,0)' },
        ],
        { duration: 2200, easing: 'ease-out' }
      );
    }, 250);
  };

  // Read view powers: "Hide empty fields" (remembered on this device) and
  // "click a field to edit it" — the editor opens and lands on that field.
  const [hideEmpty, setHideEmpty] = useState(false);
  useEffect(() => {
    try {
      setHideEmpty(localStorage.getItem('uri_pb_hide_empty') === '1');
    } catch {
      /* storage blocked — default stays */
    }
  }, []);
  const toggleHideEmpty = () =>
    setHideEmpty((v) => {
      try {
        localStorage.setItem('uri_pb_hide_empty', v ? '0' : '1');
      } catch {
        /* storage blocked */
      }
      return !v;
    });
  const editAt = (label: string) => {
    if (!editing) startEdit();
    setTimeout(() => {
      const row = document.querySelector<HTMLElement>(`[data-pb-label="${label.replace(/"/g, '\\"')}"]`);
      if (!row) return;
      row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      row.style.animation = 'pb-flash 1.8s ease-out';
      setTimeout(() => (row.style.animation = ''), 1900);
      const field = row.querySelector<HTMLElement>('input, textarea, select, [contenteditable="true"]');
      field?.focus({ preventScroll: true });
    }, 300);
  };

  const startEdit = () => {
    if (!profile) return;
    console.log('📖 LOAD PLAYBOOK DEBUG:', {
      logo_position: profile.logo_position,
      logo_size: profile.logo_size,
      profile,
    });
    setBrandName(profile.brand_name ?? '');
    setIndustry(profile.industry ?? '');
    setWebsite(profile.website ?? '');
    setDescription(profile.product_description ?? '');
    setTagline(profile.tagline ?? '');
    setKeyProducts([...(profile.key_products_services ?? [])]);
    setSameToneEverywhere(profile.same_tone_everywhere ?? true);
    setPlatformTones({ ...(profile.platform_tones ?? {}) });
    setPostingTimeMode(profile.posting_time_mode ?? '');
    setPostingTimePrefs({ ...(profile.posting_time_prefs ?? {}) });
    setPriceRange(profile.price_range ?? '');
    setUsp(profile.unique_selling_proposition ?? '');
    setBusinessStage(profile.business_stage ?? '');
    setBusinessPriorities([...(profile.business_priorities ?? [])]);
    setVoiceSample(profile.voice_sample ?? '');
    setVoiceTraits(
      profile.derived_voice || (profile.personality_quiz ? Object.values(profile.personality_quiz).join(', ') : '')
    );
    setColors([...(profile.brand_colors ?? [])]);
    setPillars([...(profile.content_pillars ?? [])]);
    setKeyDates([...(profile.key_dates ?? [])]);
    setFormats([...(profile.preferred_formats ?? [])]);
    setAvoidTopics(profile.guardrails?.avoid_topics ?? '');
    setBannedWords(profile.guardrails?.banned_words ?? '');
    setEmojiUsage(profile.guardrails?.emoji_usage ?? '');
    setMaxHash(profile.guardrails?.max_hashtags ?? '');
    setCompliance(profile.guardrails?.compliance_notes ?? '');
    setCtaStyles([...(profile.cta_styles ?? [])]);
    setDefaultLink(profile.default_link ?? '');
    // audience_age_range/region are saved as a single comma-joined string
    // (e.g. "Gen Z (18-24), Millennials (25-40)"), not an array — wrapping the
    // whole string as one array element (the old `[age]`) meant none of the
    // individual chips ever matched via .includes() on re-entering edit mode,
    // so nothing showed as selected, and re-clicking chips appended fresh
    // selections onto the untouched blob instead of toggling them, compounding
    // duplicates on every edit/save cycle. Split back into individual values
    // and de-dupe so profiles already corrupted by the old bug self-heal on
    // the next edit rather than needing every chip manually toggled off/on.
    const splitList = (v?: string | string[]): string[] =>
      Array.from(
        new Set(
          Array.isArray(v)
            ? v
            : v
              ? v
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : []
        )
      );
    setAudienceAge(splitList(profile.audience_age_range));
    setPrimaryGoal(profile.primary_goal ?? '');
    setTargetPlatforms([...(profile.target_platforms ?? [])]);
    setIdealCustomerProfile(profile.ideal_customer_profile ?? '');
    setCustomerGender(profile.customer_gender ?? '');
    setCustomerLocation(profile.customer_location ?? '');
    setCustomerOccupation(profile.customer_occupation ?? '');
    setCustomerIncomeLevel(profile.customer_income_level ?? '');
    setCustomerInterests([...(profile.customer_interests ?? [])]);
    setCustomerPainPoints([...(profile.customer_pain_points ?? [])]);
    setCustomerNeeds([...(profile.customer_needs ?? [])]);
    setCustomerObjections([...(profile.customer_objections ?? [])]);
    setWhyChooseUs(profile.why_customers_choose_us ?? '');
    setProofPoints([...(profile.proof_points ?? [])]);
    setCustomerDesires([...(profile.customer_desires ?? [])]);
    setCustomerFears([...(profile.customer_fears ?? [])]);
    setCustomerFrustrations([...(profile.customer_frustrations ?? [])]);
    setCustomerAspirations([...(profile.customer_aspirations ?? [])]);
    setCustomerHesitations([...(profile.customer_hesitations ?? [])]);
    setCommonQuestions([...(profile.common_questions ?? [])]);
    setBuyingTriggers([...(profile.buying_triggers ?? [])]);
    setWordsToAvoid([...(profile.words_to_avoid ?? [])]);
    const comps = profile.competitor_handles ?? [];
    setCompetitors([comps[0] ?? '', comps[1] ?? '', comps[2] ?? '']);
    setLanguages([...(profile.languages ?? [])]);
    setRegion(splitList(profile.region));
    setCadence(profile.posting_cadence ?? '');
    setApproval(normalizeApproval(profile.approval_workflow));
    setLogoUrl(profile.logo_url ?? '');
    setLogoPosition(profile.logo_position ?? 'bottom_right');
    setLogoSize((profile.logo_size ?? 'small') as 'small' | 'medium' | 'large');
    setLogoError('');
    setActiveStyleTab('default');
    loadStyleTab('default', profile);
    setFontStyle(profile.font_style ?? '');
    setPrimaryFont(profile.primary_font ?? '');
    setSecondaryFont(profile.secondary_font ?? '');
    setPrimaryCustomFonts(profile.primary_custom_fonts ?? []);
    setPrimaryCustomFontSelectedUrl(profile.primary_custom_font_selected_url ?? '');
    setSecondaryCustomFonts(profile.secondary_custom_fonts ?? []);
    setSecondaryCustomFontSelectedUrl(profile.secondary_custom_font_selected_url ?? '');
    setEditing(true);
  };

  const handleSave = async () => {
    // Validate required fields
    if (!brandName.trim()) {
      alert('Please enter your brand name before saving.');
      return;
    }
    if (!industry.trim()) {
      alert('Please select your industry before saving.');
      return;
    }

    setSaving(true);
    try {
      // Library styles (style_selections) are only ever persisted here, on
      // the main Save button — unlike custom guides, nothing auto-saves
      // them. So which slot they land in has to follow the active tab the
      // same way the auto-save handlers above do: the flat fields for
      // Default, or that platform's entry in the *_by_platform maps
      // otherwise, leaving every other platform's own override untouched.
      const isDefaultStyleTab = activeStyleTab === 'default';
      const visualStyleFields: Partial<BrandProfileData> = isDefaultStyleTab
        ? {
            style_selections: styleSelections,
            style_prompt_fragments: styleSelections.map((slug) => getStyle(slug)?.promptFragment ?? ''),
            selected_custom_guides: selectedCustomGuides,
            selected_custom_guides_v2: selectedCustomGuidesV2,
          }
        : {
            style_selections_by_platform: {
              ...(profile?.style_selections_by_platform ?? {}),
              [activeStyleTab]: styleSelections,
            },
            selected_custom_guides_by_platform: {
              ...(profile?.selected_custom_guides_by_platform ?? {}),
              [activeStyleTab]: selectedCustomGuides,
            },
            selected_custom_guides_v2_by_platform: {
              ...(profile?.selected_custom_guides_v2_by_platform ?? {}),
              [activeStyleTab]: selectedCustomGuidesV2,
            },
          };

      const updated: BrandProfileData = {
        ...profile,
        brand_name: brandName,
        industry,
        website,
        product_description: description,
        tagline,
        key_products_services: keyProducts,
        same_tone_everywhere: sameToneEverywhere,
        platform_tones: platformTones,
        posting_time_mode: postingTimeMode,
        posting_time_prefs: postingTimePrefs,
        price_range: priceRange,
        unique_selling_proposition: usp,
        business_stage: (businessStage || '') as BrandProfileData['business_stage'],
        business_priorities: businessPriorities,
        voice_sample: voiceSample,
        derived_voice: voiceTraits.trim(),
        brand_colors: colors,
        content_pillars: pillars,
        key_dates: keyDates,
        preferred_formats: formats,
        guardrails: {
          avoid_topics: avoidTopics,
          banned_words: bannedWords,
          emoji_usage: emojiUsage,
          max_hashtags: maxHash,
          compliance_notes: compliance,
        },
        cta_styles: ctaStyles,
        default_link: defaultLink,
        audience_age_range: audienceAge.join(', '),
        primary_goal: primaryGoal,
        target_platforms: targetPlatforms,
        ideal_customer_profile: idealCustomerProfile,
        customer_gender: customerGender,
        customer_location: customerLocation,
        customer_occupation: customerOccupation,
        customer_income_level: customerIncomeLevel,
        customer_interests: customerInterests,
        customer_pain_points: customerPainPoints,
        customer_needs: customerNeeds,
        customer_objections: customerObjections,
        why_customers_choose_us: whyChooseUs,
        proof_points: proofPoints,
        customer_desires: customerDesires,
        customer_fears: customerFears,
        customer_frustrations: customerFrustrations,
        customer_aspirations: customerAspirations,
        customer_hesitations: customerHesitations,
        common_questions: commonQuestions,
        buying_triggers: buyingTriggers,
        words_to_avoid: wordsToAvoid,
        competitor_handles: competitors.filter(Boolean),
        languages,
        region: region.join(', '),
        posting_cadence: cadence,
        approval_workflow: approval,
        // null, not undefined — an empty string here means the brand
        // explicitly removed their logo, and undefined-valued keys get
        // silently dropped by JSON.stringify before the request is even
        // sent, so the backend would never see the clear.
        logo_url: logoUrl || null,
        logo_position: logoPosition,
        logo_size: logoSize,
        ...visualStyleFields,
        font_style: fontStyle,
        font_style_prompt: getFont(fontStyle)?.promptFragment ?? '',
        primary_font: primaryFont,
        primary_font_prompt: getFont(primaryFont)?.promptFragment ?? '',
        secondary_font: secondaryFont,
        secondary_font_prompt: getFont(secondaryFont)?.promptFragment ?? '',
        primary_custom_fonts: primaryCustomFonts,
        primary_custom_font_selected_url: primaryCustomFontSelectedUrl,
        secondary_custom_fonts: secondaryCustomFonts,
        secondary_custom_font_selected_url: secondaryCustomFontSelectedUrl,
      };
      console.log('💾 SAVE PLAYBOOK DEBUG:', { logoPosition, logoSize, updated_logo_size: updated.logo_size });
      console.log('💾 FULL PAYLOAD BEING SENT:', JSON.stringify(updated, null, 2));
      const saveRes = await BrandProfileService.save(updated);
      if (!saveRes.status) {
        throw new Error(saveRes.responseMessage || 'Save failed');
      }
      onProfileUpdate(saveRes.responseData ?? updated);
      setEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save profile. Please try again.';
      alert(msg);
    } finally {
      setSaving(false);
    }
  };

  const p = profile;
  const ageVal = p?.audience_age_range;
  const ageDisplay = Array.isArray(ageVal) ? ageVal : ageVal ? [ageVal] : [];
  const regVal = p?.region;
  const regDisplay = Array.isArray(regVal) ? regVal : regVal ? [regVal] : [];

  const ALL_FORMATS = [
    'Reels / Short video',
    'Carousel posts',
    'Static image',
    'Long-form article',
    'Infographic',
    'Story',
    'Thread / X post',
    'Poll',
    'Live session',
  ];
  const ALL_CTA = [
    'Link in bio',
    'Shop now',
    'DM us',
    'Book a call',
    'Learn more',
    'Sign up',
    'Download',
    'Visit our website',
    'Use code...',
  ];

  const addCustomCtaPlaybook = () => {
    const trimmed = customCta.trim();
    if (trimmed && !ctaStyles.includes(trimmed)) {
      setCtaStyles([...ctaStyles, trimmed]);
      setCustomCta('');
    }
  };

  const removeCtaPlaybook = (cta: string) => {
    setCtaStyles(ctaStyles.filter((c) => c !== cta));
  };
  const ALL_AGES = ['Gen Z (18-24)', 'Millennials (25-40)', 'Gen X (41-56)', 'Boomers (57+)', 'Everyone'];
  const ALL_GOALS = [
    'Brand Awareness',
    'Drive Sales',
    'Grow Following',
    'Build Community',
    'Lead Generation',
    'Website Traffic',
  ];
  const ALL_PLATFORMS = ['Instagram', 'Facebook', 'X / Twitter', 'LinkedIn', 'TikTok', 'Pinterest', 'YouTube'];
  // Per-platform Visual Style tabs — 'default' is the brand-wide fallback
  // (the flat style_selections/selected_custom_guides(_v2) fields, unchanged
  // behaviour for anyone who never touches the other tabs). The other four
  // keys match ContentGeneratorForm.tsx's PLATFORMS list exactly — those are
  // the literal `platform` values _generate_image_bg receives, so a tab here
  // only ever has an effect if it uses the same key that generation itself
  // will look up.
  const STYLE_PLATFORM_TABS: { key: string; label: string }[] = [
    { key: 'default', label: 'Default' },
    { key: 'facebook', label: 'Facebook' },
    { key: 'instagram', label: 'Instagram' },
    { key: 'twitter', label: 'Twitter / X' },
    { key: 'linkedin', label: 'LinkedIn' },
  ];
  const ALL_LANGS = ['English', 'Yoruba', 'Pidgin', 'French', 'Hausa', 'Igbo', 'Swahili', 'Other'];
  const ALL_REGIONS = [
    'Nigeria',
    'West Africa',
    'Pan-African',
    'United States',
    'United Kingdom',
    'Global / International',
    'Other',
  ];
  const ALL_CADENCE = ['Daily', '3–4x per week', '2–3x per week', 'Weekly', 'Bi-weekly'];
  const ALL_APPROVAL = APPROVAL_OPTIONS;

  return (
    <PbUsedInContext.Provider
      value={{ usedIn: health?.used_in ?? {}, sections: health?.sections ?? {}, sources: playbookSources(profile) }}
    >
      <PbEditContext.Provider value={{ onEdit: editAt, onEditSection: jumpToSection, hideEmpty }}>
        <SubPage
          title="Brand Playbook"
          section="Settings"
          icon="book"
          desc="Everything URI Agent knows about your brand"
          onJane={onJane}
          isMobile={isMobile}
          onOpenSectionNav={onOpenSectionNav}
        >
          {/* Action bar. Reading: a quiet row (not sticky, so it never covers a
            section). Editing: a slim floating save bar that stays in reach. */}
          <div
            className="pb-actions"
            style={{
              position: editing ? 'sticky' : 'static',
              top: 8,
              zIndex: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
              marginBottom: 12,
              padding: editing ? '8px 10px 8px 14px' : '0 0 2px',
              borderRadius: 12,
              background: editing ? 'rgba(255,255,255,.88)' : 'transparent',
              backdropFilter: editing ? 'blur(8px)' : undefined,
              boxShadow: editing ? '0 6px 20px rgba(26,10,18,.10)' : 'none',
              border: editing ? '1px solid #f0dbe4' : 'none',
            }}
          >
            <style>{`
            .pb-row .pb-row-edit { opacity: 0; transition: opacity .15s; }
            .pb-row:hover .pb-row-edit, .pb-row .pb-row-edit:focus { opacity: 1; }
            @keyframes pb-flash { 0% { box-shadow: 0 0 0 3px rgba(194,24,91,.5); } 100% { box-shadow: 0 0 0 0 rgba(194,24,91,0); } }
          `}</style>
            {editing ? (
              <span style={{ fontSize: 12.5, color: '#7a6470', fontWeight: 600 }}>
                Editing your Playbook — save when you&rsquo;re done
              </span>
            ) : (
              <span style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                {saved && <span style={{ fontSize: 12.5, color: '#16a34a', fontWeight: 600 }}>✓ Changes saved</span>}
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    fontSize: 12.5,
                    color: '#666',
                    cursor: 'pointer',
                    userSelect: 'none',
                  }}
                >
                  <span
                    role="switch"
                    aria-checked={hideEmpty}
                    tabIndex={0}
                    onClick={() => toggleHideEmpty()}
                    onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && toggleHideEmpty()}
                    style={{
                      width: 30,
                      height: 17,
                      borderRadius: 999,
                      background: hideEmpty ? '#C2185B' : '#d9d4d7',
                      position: 'relative',
                      transition: 'background .15s',
                      flexShrink: 0,
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        top: 2,
                        left: hideEmpty ? 15 : 2,
                        width: 13,
                        height: 13,
                        borderRadius: '50%',
                        background: '#fff',
                        transition: 'left .15s',
                      }}
                    />
                  </span>
                  <span onClick={() => toggleHideEmpty()}>Hide empty fields</span>
                </label>
              </span>
            )}
            {!editing ? (
              <button
                onClick={startEdit}
                style={{
                  padding: '7px 16px',
                  borderRadius: 9,
                  border: '1.5px solid #C2185B',
                  background: '#fff',
                  color: '#C2185B',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontFamily: 'var(--wf)',
                }}
              >
                Edit Playbook
              </button>
            ) : (
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  onClick={() => setEditing(false)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: 9,
                    border: '1.5px solid #e5e3df',
                    background: '#fff',
                    color: '#666',
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontFamily: 'var(--wf)',
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  style={{
                    padding: '7px 16px',
                    borderRadius: 9,
                    border: 'none',
                    background: 'linear-gradient(135deg,#C2185B,#8E1545)',
                    color: '#fff',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontFamily: 'var(--wf)',
                    opacity: saving ? 0.7 : 1,
                  }}
                >
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            )}
          </div>

          {features.website_playbook && (
            <PlaybookWebsitePanel
              profile={profile}
              onProfileUpdate={onProfileUpdate}
              disabledReason={editing ? 'Save or cancel your edits first, then read your website.' : undefined}
            />
          )}
          <TellJane
            profile={profile}
            onProfileUpdate={onProfileUpdate}
            disabledReason={editing ? 'Save or cancel your edits first, then tell Jane.' : undefined}
          />
          <PlaybookHealth
            health={health}
            profile={profile}
            onProfileUpdate={onProfileUpdate}
            editing={editing}
            onJump={jumpToSection}
          />

          {/* Brand Identity */}
          <PbSection title="Brand Identity">
            {/* Logo row */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 0',
                borderBottom: '1px solid #f3f1ee',
              }}
            >
              <span style={{ fontSize: 12.5, color: '#888', fontWeight: 600, minWidth: 120 }}>Logo</span>
              {!editing ? (
                p?.logo_url ? (
                  <img
                    src={p.logo_url}
                    alt="brand logo"
                    style={{ maxHeight: 44, maxWidth: 140, objectFit: 'contain', borderRadius: 6 }}
                  />
                ) : (
                  <span style={{ fontSize: 13, color: '#bbb' }}>—</span>
                )
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setLogoError('');
                      setLogoUploading(true);
                      try {
                        const res = await BrandProfileService.uploadLogo(file);
                        if (res.status && res.responseData?.logo_url) {
                          setLogoUrl(res.responseData.logo_url);
                        } else {
                          setLogoError('Upload failed. Please try again.');
                        }
                      } catch {
                        setLogoError('Upload failed. Please try again.');
                      } finally {
                        setLogoUploading(false);
                        e.target.value = '';
                      }
                    }}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {logoUrl && (
                      <img
                        src={logoUrl}
                        alt="logo preview"
                        style={{ maxHeight: 36, maxWidth: 120, objectFit: 'contain', borderRadius: 4 }}
                      />
                    )}
                    <button
                      onClick={() => logoInputRef.current?.click()}
                      disabled={logoUploading}
                      style={{
                        padding: '5px 12px',
                        borderRadius: 7,
                        border: '1.5px solid #C2185B',
                        background: '#fff',
                        color: '#C2185B',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: logoUploading ? 'not-allowed' : 'pointer',
                        fontFamily: 'var(--wf)',
                        opacity: logoUploading ? 0.6 : 1,
                      }}
                    >
                      {logoUploading ? 'Uploading…' : logoUrl ? 'Replace logo' : 'Upload logo'}
                    </button>
                    {logoUrl && !logoUploading && (
                      <button
                        onClick={() => setLogoUrl('')}
                        style={{
                          padding: '5px 12px',
                          borderRadius: 7,
                          border: '1.5px solid #edecea',
                          background: '#fff',
                          color: '#888',
                          fontSize: 12.5,
                          cursor: 'pointer',
                          fontFamily: 'var(--wf)',
                        }}
                      >
                        Remove logo
                      </button>
                    )}
                  </div>
                  {logoError && <span style={{ fontSize: 11.5, color: '#EF4444' }}>{logoError}</span>}
                </div>
              )}
            </div>

            {/* Logo Position */}
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                padding: '10px 0',
                borderBottom: '1px solid #f3f1ee',
              }}
            >
              <span style={{ fontSize: 12.5, color: '#888', fontWeight: 600, minWidth: 120, paddingTop: 4 }}>
                Logo Position
              </span>
              {!editing ? (
                <span style={{ fontSize: 13, color: '#555', textTransform: 'capitalize' }}>
                  {(p?.logo_position ?? 'bottom_right').replace(/_/g, ' ')}
                </span>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                  {(() => {
                    const positions = [
                      { value: 'top_left', label: '↖', title: 'Top Left' },
                      { value: 'top_center', label: '↑', title: 'Top Center' },
                      { value: 'top_right', label: '↗', title: 'Top Right' },
                      { value: 'center', label: '✛', title: 'Center' },
                      { value: 'bottom_left', label: '↙', title: 'Bottom Left' },
                      { value: 'bottom_center', label: '↓', title: 'Bottom Center' },
                      { value: 'bottom_right', label: '↘', title: 'Bottom Right' },
                    ];
                    return (
                      <div style={{ display: 'inline-grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                        {positions.map((pos) => (
                          <button
                            key={pos.value}
                            title={pos.title}
                            onClick={() => setLogoPosition(pos.value)}
                            style={{
                              width: 38,
                              height: 38,
                              borderRadius: 8,
                              border: `2px solid ${logoPosition === pos.value ? '#C2185B' : '#e5e3df'}`,
                              background: logoPosition === pos.value ? '#fce4ec' : '#fff',
                              color: logoPosition === pos.value ? '#C2185B' : '#9CA3AF',
                              fontSize: 14,
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontFamily: 'var(--wf)',
                            }}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                  <span style={{ fontSize: 11, color: '#C2185B', fontWeight: 600 }}>
                    {logoPosition.replace(/_/g, ' ')}
                  </span>
                </div>
              )}
            </div>

            {/* Logo Size */}
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                padding: '10px 0',
                borderBottom: '1px solid #f3f1ee',
              }}
            >
              <span style={{ fontSize: 12.5, color: '#888', fontWeight: 600, minWidth: 120, paddingTop: 4 }}>
                Logo Size
              </span>
              {!editing ? (
                <span style={{ fontSize: 13, color: '#555', textTransform: 'capitalize' }}>{logoSize}</span>
              ) : (
                <div style={{ display: 'flex', gap: 6 }}>
                  {(['small', 'medium', 'large'] as const).map((size) => (
                    <button
                      key={size}
                      onClick={() => {
                        console.log('🎯 Logo size button clicked:', size);
                        setLogoSize(size);
                      }}
                      style={{
                        padding: '6px 16px',
                        borderRadius: 6,
                        border: logoSize === size ? '1.5px solid #C2185B' : '1.5px solid #e5e7eb',
                        background: logoSize === size ? '#FFF5F9' : '#fff',
                        color: logoSize === size ? '#C2185B' : '#6b7280',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        textTransform: 'capitalize',
                        fontFamily: 'var(--wf)',
                      }}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <PbRow
              label="Brand name"
              value={p?.brand_name}
              editing={editing}
              input={<PbInput value={brandName} onChange={setBrandName} placeholder="e.g. Paystack" />}
              tooltip="The name the AI will use to refer to your brand in every generated post"
            />
            <PbRow
              label="Industry"
              value={p?.industry}
              editing={editing}
              input={<PbInput value={industry} onChange={setIndustry} placeholder="e.g. Fintech" />}
              tooltip="Used to find relevant trending topics in Market Intel and tune content tone to your sector"
            />
            <PbRow
              label="Website"
              value={p?.website}
              editing={editing}
              input={<PbInput value={website} onChange={setWebsite} placeholder="https://..." />}
              tooltip="Included when the AI adds a link to your posts or CTAs"
            />
            <PbRow
              label="Description"
              value={p?.product_description}
              editing={editing}
              input={
                <PbInput
                  value={description}
                  onChange={setDescription}
                  placeholder="What does your business do?"
                  textarea
                />
              }
              tooltip="A short summary of what your business does — the AI reads this to keep every post on-brand and accurate"
            />
            <PbRow
              label="Tagline"
              value={p?.tagline}
              editing={editing}
              input={<PbInput value={tagline} onChange={setTagline} placeholder="e.g. Fresh food, fast." />}
              tooltip="Your brand's short slogan — the AI may close posts with it and shows it on poster-style images"
            />
            <PbRow
              label="Key products / services"
              value={p?.key_products_services}
              editing={editing}
              input={
                <PbListInput
                  value={keyProducts}
                  onChange={setKeyProducts}
                  placeholder="e.g. jollof rice bowls, party trays, catering — press Enter after each"
                />
              }
              tooltip="What you sell — posts mention the most relevant one, the inbox can quote it, and Market Intel uses it to find buyers"
            />
          </PbSection>

          {/* Business Details */}
          <PbSection title="Business Details">
            <PbRow
              label="Price range"
              value={p?.price_range}
              editing={editing}
              input={
                <PbInput
                  value={priceRange}
                  onChange={setPriceRange}
                  placeholder="e.g. Budget-friendly / Mid-range / Premium"
                />
              }
              tooltip="Helps the AI match tone and vocabulary to your price tier"
            />
            <PbRow
              label="What makes you different"
              value={p?.unique_selling_proposition}
              editing={editing}
              input={
                <PbInput
                  value={usp}
                  onChange={setUsp}
                  placeholder="e.g. Only same-day delivery bakery in Lekki"
                  textarea
                />
              }
              tooltip="Your unique selling proposition — the AI weaves this into hooks and CTAs"
            />
            <PbRow
              label="Business stage"
              value={p?.business_stage}
              editing={editing}
              input={
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {[
                    { v: 'new', l: 'Just starting out' },
                    { v: 'growing', l: 'Growing' },
                    { v: 'established', l: 'Established' },
                    { v: 'market_leader', l: 'Market leader' },
                  ].map((s) => (
                    <PbChip
                      key={s.v}
                      label={s.l}
                      active={businessStage === s.v}
                      onClick={() => setBusinessStage(s.v)}
                    />
                  ))}
                </div>
              }
              tooltip="Shapes calendar tone — e.g. trust-building for a new business vs. authority for an established one"
            />
            <PbRow
              label="Current business priorities"
              value={p?.business_priorities}
              editing={editing}
              input={
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {[
                    'Growing revenue',
                    'Building brand awareness',
                    'Launching new offerings',
                    'Retaining customers',
                    'Expanding to new markets',
                  ].map((pr) => (
                    <PbChip
                      key={pr}
                      label={pr}
                      active={businessPriorities.includes(pr)}
                      onClick={() => pbTgl(businessPriorities, setBusinessPriorities, pr)}
                    />
                  ))}
                </div>
              }
            />
          </PbSection>

          {/* Brand Colors */}
          <PbSection title="Brand Colors">
            {!editing ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(p?.brand_colors ?? []).length > 0 ? (
                  (p?.brand_colors ?? []).map((c, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div
                        style={{ width: 22, height: 22, borderRadius: 6, background: c, border: '1px solid #edecea' }}
                      />
                      <span style={{ fontSize: 12.5, color: '#555' }}>{c}</span>
                    </div>
                  ))
                ) : (
                  <span style={{ fontSize: 13, color: '#bbb' }}>—</span>
                )}
              </div>
            ) : (
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  {colors.map((c, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 10px',
                        borderRadius: 8,
                        border: '1.5px solid #e5e3df',
                        background: '#fff',
                      }}
                    >
                      <div style={{ width: 16, height: 16, borderRadius: 4, background: c }} />
                      <span style={{ fontSize: 12.5 }}>{hexToColorName(c)}</span>
                      <span style={{ fontSize: 11, color: '#999', marginLeft: 2 }}>({c})</span>
                      <button
                        onClick={() => setColors(colors.filter((_, j) => j !== i))}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#bbb',
                          cursor: 'pointer',
                          fontSize: 14,
                          lineHeight: 1,
                          padding: 0,
                          marginLeft: 2,
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start', position: 'relative' }}>
                  <div style={{ flex: 1, position: 'relative' }}>
                    <label style={{ fontSize: 12, color: '#666', marginBottom: 4, display: 'block', fontWeight: 500 }}>
                      Click to pick a color
                    </label>
                    <div
                      onClick={() => setShowColorPicker(!showColorPicker)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1.5px solid #e5e3df',
                        background: '#fff',
                        cursor: 'pointer',
                        fontFamily: 'var(--wf)',
                        transition: 'all 0.2s ease',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = '#C2185B';
                        e.currentTarget.style.boxShadow = '0 2px 8px rgba(194, 24, 91, 0.1)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = '#e5e3df';
                        e.currentTarget.style.boxShadow = 'none';
                      }}
                    >
                      <div
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 6,
                          background: newColor,
                          border: '1px solid #ddd',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                        }}
                      />
                      <span style={{ fontSize: 13, flex: 1, fontWeight: 500 }}>{hexToColorName(newColor)}</span>
                      <span style={{ fontSize: 11, color: '#999' }}>{newColor}</span>
                      <span style={{ fontSize: 10, color: '#999', marginLeft: 4 }}>▼</span>
                    </div>
                    {showColorPicker && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: 0,
                          marginTop: 8,
                          padding: 12,
                          borderRadius: 12,
                          background: '#fff',
                          boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
                          zIndex: 1000,
                        }}
                      >
                        <HexColorPicker color={newColor} onChange={setNewColor} />
                        <input
                          value={newColor}
                          onChange={(e) => {
                            let v = e.target.value;
                            if (v && !v.startsWith('#')) v = '#' + v;
                            setNewColor(v);
                          }}
                          placeholder="#CD1B78"
                          spellCheck={false}
                          style={{
                            marginTop: 10,
                            width: '100%',
                            padding: '7px 10px',
                            borderRadius: 6,
                            border: isValidHexColor(newColor) ? '1px solid #ddd' : '1.5px solid #e57373',
                            fontSize: 12.5,
                            fontFamily: 'var(--mono, monospace)',
                            outline: 'none',
                            boxSizing: 'border-box',
                          }}
                        />
                        <button
                          onClick={() => setShowColorPicker(false)}
                          style={{
                            marginTop: 8,
                            width: '100%',
                            padding: '6px 12px',
                            borderRadius: 6,
                            border: '1px solid #ddd',
                            background: '#f5f5f5',
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: 'pointer',
                            fontFamily: 'var(--wf)',
                          }}
                        >
                          Close
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      if (isValidHexColor(newColor)) {
                        setColors([...colors, newColor.trim()]);
                        setShowColorPicker(false);
                      }
                    }}
                    disabled={!isValidHexColor(newColor)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 8,
                      border: '1.5px solid #C2185B',
                      background: '#fff',
                      color: '#C2185B',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: isValidHexColor(newColor) ? 'pointer' : 'not-allowed',
                      opacity: isValidHexColor(newColor) ? 1 : 0.5,
                      whiteSpace: 'nowrap',
                      fontFamily: 'var(--wf)',
                    }}
                  >
                    + Add
                  </button>
                </div>
              </div>
            )}
          </PbSection>

          {/* Brand Voice */}
          <PbSection title="Brand Voice">
            <div style={{ marginBottom: 4 }}>
              <PbRow
                label="Personality traits"
                value={p?.derived_voice || (p?.personality_quiz ? Object.values(p.personality_quiz).join(', ') : '')}
                editing={editing}
                tooltip="How your brand sounds, in a few words — e.g. warm, witty, straight-talking. Jane writes in this voice everywhere."
                input={
                  <PbInput
                    value={voiceTraits}
                    onChange={setVoiceTraits}
                    placeholder="e.g. warm, witty, straight-talking"
                  />
                }
              />
            </div>
            <div style={{ marginTop: 12 }}>
              <PbRow
                label="Voice sample"
                value={p?.voice_sample}
                editing={editing}
                input={
                  <PbInput
                    value={voiceSample}
                    onChange={setVoiceSample}
                    placeholder="A sample of how your brand writes..."
                    textarea
                  />
                }
                tooltip="Paste an example of your brand writing — a past caption, email, or ad copy. The AI mimics this style in every post it generates."
              />
            </div>
            <div style={{ marginTop: 12 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 6,
                }}
              >
                Tone per platform
              </div>
              {!editing ? (
                <div style={{ fontSize: 13, color: '#111' }}>
                  {p?.same_tone_everywhere === false && Object.values(p?.platform_tones ?? {}).some(Boolean)
                    ? Object.entries(p?.platform_tones ?? {})
                        .filter(([, t]) => t)
                        .map(([pl, t]) => `${TONE_PLATFORM_LABELS[pl] ?? pl}: ${t}`)
                        .join(' · ')
                    : 'Same tone on every platform'}
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                    <PbChip
                      label="Same tone everywhere"
                      active={sameToneEverywhere}
                      onClick={() => setSameToneEverywhere(true)}
                    />
                    <PbChip
                      label="Different tone per platform"
                      active={!sameToneEverywhere}
                      onClick={() => setSameToneEverywhere(false)}
                    />
                  </div>
                  {!sameToneEverywhere &&
                    Object.entries(TONE_PLATFORM_LABELS).map(([pl, label]) => (
                      <PbRow
                        key={pl}
                        label={label}
                        value={p?.platform_tones?.[pl]}
                        editing={editing}
                        input={
                          <PbInput
                            value={platformTones[pl] ?? ''}
                            onChange={(v) => setPlatformTones((prev) => ({ ...prev, [pl]: v }))}
                            placeholder={TONE_EXAMPLES[pl] ?? 'e.g. friendly and clear'}
                          />
                        }
                        tooltip={`How posts on ${label} should sound. Leave empty to use your main brand voice there.`}
                      />
                    ))}
                </>
              )}
            </div>
          </PbSection>

          {/* Content Strategy */}
          <PbSection title="Content Strategy">
            <div style={{ marginBottom: 12 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Content pillars
                <BrandTooltip
                  title="The core themes your brand posts about — e.g. 'Product Tips', 'Customer Stories', 'Industry News'. The AI rotates through these to keep your feed varied."
                  arrow
                  placement="right"
                >
                  <span style={{ display: 'inline-flex', cursor: 'help', marginLeft: 4 }}>
                    <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="#bbb" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 16v-4M12 8h.01" />
                    </svg>
                  </span>
                </BrandTooltip>
              </div>
              {!editing ? (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(p?.content_pillars ?? []).length > 0 ? (
                    (p?.content_pillars ?? []).map((pl, i) => (
                      <span
                        key={i}
                        style={{
                          padding: '4px 12px',
                          borderRadius: 20,
                          background: '#fdf0f6',
                          color: '#C2185B',
                          fontSize: 12.5,
                          fontWeight: 600,
                        }}
                      >
                        {typeof pl === 'string' ? pl : ((pl as { theme?: string }).theme ?? String(pl))}
                      </span>
                    ))
                  ) : (
                    <span style={{ fontSize: 13, color: '#bbb' }}>—</span>
                  )}
                </div>
              ) : (
                <div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {pillars.map((pl, i) => (
                      <span
                        key={i}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 20,
                          background: '#fdf0f6',
                          color: '#C2185B',
                          fontSize: 12.5,
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 5,
                        }}
                      >
                        {pl}
                        <button
                          onClick={() => setPillars(pillars.filter((_, j) => j !== i))}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#C2185B',
                            cursor: 'pointer',
                            fontSize: 14,
                            lineHeight: 1,
                            padding: 0,
                          }}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <PbInput value={newPillar} onChange={setNewPillar} placeholder="e.g. Education" />
                    <button
                      onClick={() => {
                        if (newPillar.trim()) {
                          setPillars([...pillars, newPillar.trim()]);
                          setNewPillar('');
                        }
                      }}
                      style={{
                        padding: '8px 14px',
                        borderRadius: 8,
                        border: '1.5px solid #C2185B',
                        background: '#fff',
                        color: '#C2185B',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        fontFamily: 'var(--wf)',
                      }}
                    >
                      + Add
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Preferred formats
              </div>
              {!editing ? (
                <div style={{ fontSize: 13, color: (p?.preferred_formats ?? []).length > 0 ? '#111' : '#bbb' }}>
                  {(p?.preferred_formats ?? []).join(', ') || '—'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {ALL_FORMATS.map((f) => (
                    <PbChip
                      key={f}
                      label={f}
                      active={formats.includes(f)}
                      onClick={() => pbTgl(formats, setFormats, f)}
                    />
                  ))}
                </div>
              )}
            </div>
          </PbSection>

          {/* Important Dates */}
          <PbSection title="Important Dates">
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Key dates
                <BrandTooltip
                  title="Product launches, sales, anniversaries — the content calendar plans around these automatically when they fall in an upcoming week."
                  arrow
                  placement="right"
                >
                  <span style={{ display: 'inline-flex', cursor: 'help', marginLeft: 4 }}>
                    <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="#bbb" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 16v-4M12 8h.01" />
                    </svg>
                  </span>
                </BrandTooltip>
              </div>
              {!editing ? (
                (p?.key_dates ?? []).length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {(p?.key_dates ?? []).map((d, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                        <span style={{ fontWeight: 600, color: '#111' }}>{d.date}</span>
                        <span style={{ color: '#ccc' }}>—</span>
                        <span style={{ color: '#555' }}>{d.label}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <span style={{ fontSize: 13, color: '#bbb' }}>—</span>
                )
              ) : (
                <div>
                  {keyDates.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 8 }}>
                      {keyDates.map((d, i) => (
                        <div
                          key={i}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            background: '#fafaf8',
                            border: '1.5px solid #e5e3df',
                            borderRadius: 8,
                            padding: '6px 10px',
                          }}
                        >
                          <span style={{ fontWeight: 600, fontSize: 12.5, color: '#111' }}>{d.date}</span>
                          <span style={{ color: '#ccc', fontSize: 12.5 }}>—</span>
                          <span style={{ flex: 1, fontSize: 12.5, color: '#555' }}>{d.label}</span>
                          <button
                            onClick={() => setKeyDates(keyDates.filter((_, j) => j !== i))}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#999',
                              cursor: 'pointer',
                              fontSize: 15,
                              lineHeight: 1,
                              padding: 0,
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="date"
                      value={newKeyDate}
                      onChange={(e) => setNewKeyDate(e.target.value)}
                      style={{
                        flex: '0 0 150px',
                        padding: '8px 11px',
                        borderRadius: 8,
                        border: '1.5px solid #e5e3df',
                        fontSize: 13,
                        fontFamily: 'var(--wf)',
                        outline: 'none',
                        background: '#fafaf8',
                        color: '#111',
                      }}
                    />
                    <PbInput
                      value={newKeyDateLabel}
                      onChange={setNewKeyDateLabel}
                      placeholder="e.g. Summer Sale Launch"
                    />
                    <button
                      onClick={() => {
                        if (newKeyDate && newKeyDateLabel.trim()) {
                          setKeyDates([...keyDates, { date: newKeyDate, label: newKeyDateLabel.trim() }]);
                          setNewKeyDate('');
                          setNewKeyDateLabel('');
                        }
                      }}
                      disabled={!newKeyDate || !newKeyDateLabel.trim()}
                      style={{
                        padding: '8px 14px',
                        borderRadius: 8,
                        border: '1.5px solid #C2185B',
                        background: '#fff',
                        color: '#C2185B',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: !newKeyDate || !newKeyDateLabel.trim() ? 'not-allowed' : 'pointer',
                        opacity: !newKeyDate || !newKeyDateLabel.trim() ? 0.5 : 1,
                        whiteSpace: 'nowrap',
                        fontFamily: 'var(--wf)',
                      }}
                    >
                      + Add
                    </button>
                  </div>
                </div>
              )}
            </div>
          </PbSection>

          {/* Audience */}
          <PbSection title="Audience">
            <div style={{ marginBottom: 12 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Age range
              </div>
              {!editing ? (
                <div style={{ fontSize: 13, color: ageDisplay.length > 0 ? '#111' : '#bbb' }}>
                  {ageDisplay.join(', ') || '—'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {ALL_AGES.map((a) => (
                    <PbChip
                      key={a}
                      label={a}
                      active={audienceAge.includes(a)}
                      onClick={() => pbTgl(audienceAge, setAudienceAge, a)}
                    />
                  ))}
                </div>
              )}
            </div>
            <div style={{ marginBottom: 12 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Primary goal
              </div>
              {!editing ? (
                <div style={{ fontSize: 13, color: p?.primary_goal ? '#111' : '#bbb' }}>{p?.primary_goal || '—'}</div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {ALL_GOALS.map((g) => (
                    <PbChip
                      key={g}
                      label={g}
                      active={primaryGoal === g}
                      onClick={() => setPrimaryGoal(g === primaryGoal ? '' : g)}
                    />
                  ))}
                </div>
              )}
            </div>
            <div style={{ marginBottom: 12 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Priority platforms
              </div>
              {!editing ? (
                <div style={{ fontSize: 13, color: (p?.target_platforms ?? []).length > 0 ? '#111' : '#bbb' }}>
                  {(p?.target_platforms ?? []).join(', ') || '—'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {ALL_PLATFORMS.map((pl) => (
                    <PbChip
                      key={pl}
                      label={pl}
                      active={targetPlatforms.includes(pl)}
                      onClick={() => pbTgl(targetPlatforms, setTargetPlatforms, pl)}
                    />
                  ))}
                </div>
              )}
            </div>
            <div style={{ marginBottom: 12 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Ideal Customer Profile
              </div>
              {!editing ? (
                <div
                  style={{ fontSize: 13, color: p?.ideal_customer_profile ? '#111' : '#bbb', whiteSpace: 'pre-wrap' }}
                >
                  {p?.ideal_customer_profile || '—'}
                </div>
              ) : (
                <textarea
                  value={idealCustomerProfile}
                  onChange={(e) => setIdealCustomerProfile(e.target.value)}
                  placeholder="e.g. Female entrepreneurs aged 25–40 in Lagos interested in business growth and productivity tools"
                  style={{
                    width: '100%',
                    minHeight: 80,
                    padding: 12,
                    fontSize: 13,
                    border: '1.5px solid #e5e7eb',
                    borderRadius: 8,
                    fontFamily: 'inherit',
                    resize: 'vertical',
                    outline: 'none',
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = '#C2185B';
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = '#e5e7eb';
                  }}
                />
              )}
            </div>
            <PbRow
              label="Customer gender"
              value={p?.customer_gender}
              editing={editing}
              input={
                <PbInput
                  value={customerGender}
                  onChange={setCustomerGender}
                  placeholder="e.g. Primarily women (only if relevant)"
                />
              }
            />
            <PbRow
              label="Customer location"
              value={p?.customer_location}
              editing={editing}
              input={
                <PbInput value={customerLocation} onChange={setCustomerLocation} placeholder="e.g. Lagos, Nigeria" />
              }
            />
            <PbRow
              label="Customer occupation"
              value={p?.customer_occupation}
              editing={editing}
              input={
                <PbInput
                  value={customerOccupation}
                  onChange={setCustomerOccupation}
                  placeholder="e.g. Young professionals"
                />
              }
            />
            <PbRow
              label="Customer income level"
              value={p?.customer_income_level}
              editing={editing}
              input={
                <PbInput
                  value={customerIncomeLevel}
                  onChange={setCustomerIncomeLevel}
                  placeholder="e.g. Middle income"
                />
              }
            />
            <PbRow
              label="Customer interests"
              value={p?.customer_interests}
              editing={editing}
              input={
                <PbListInput
                  value={customerInterests}
                  onChange={setCustomerInterests}
                  placeholder="e.g. fitness, wellness, personal finance — press Enter after each"
                />
              }
            />
            <PbRow
              label="Customer pain points"
              value={p?.customer_pain_points}
              editing={editing}
              input={
                <PbListInput
                  value={customerPainPoints}
                  onChange={setCustomerPainPoints}
                  placeholder="e.g. no time to cook, hard to find reliable delivery — press Enter after each"
                />
              }
            />
            <PbRow
              label="Customer needs"
              value={p?.customer_needs}
              editing={editing}
              input={
                <PbListInput
                  value={customerNeeds}
                  onChange={setCustomerNeeds}
                  placeholder="e.g. fast turnaround, transparent pricing — press Enter after each"
                />
              }
            />
            <PbRow
              label="Common objections"
              value={p?.customer_objections}
              editing={editing}
              input={
                <PbListInput
                  value={customerObjections}
                  onChange={setCustomerObjections}
                  placeholder="e.g. too expensive, not sure it works — press Enter after each"
                />
              }
            />
            <PbRow
              label="Why customers choose you"
              value={p?.why_customers_choose_us}
              editing={editing}
              input={
                <PbInput
                  value={whyChooseUs}
                  onChange={setWhyChooseUs}
                  placeholder="e.g. We deliver same-day, still warm from the oven"
                  textarea
                />
              }
            />
            <PbRow
              label="Proof points / testimonials"
              value={p?.proof_points}
              editing={editing}
              input={
                <PbListInput
                  value={proofPoints}
                  onChange={setProofPoints}
                  placeholder={'e.g. "Cut our content time in half" — Jane, Acme Co. — press Enter after each'}
                />
              }
            />
            {/* URI Content Calendar Generation addendum §1-4 — customer psychology
            fields with no prior slot, distinct from pain points/needs/objections above */}
            <PbRow
              label="Customer desires"
              value={p?.customer_desires}
              editing={editing}
              input={
                <PbListInput
                  value={customerDesires}
                  onChange={setCustomerDesires}
                  placeholder="e.g. glowing skin without a 10-step routine — press Enter after each"
                />
              }
            />
            <PbRow
              label="Customer fears"
              value={p?.customer_fears}
              editing={editing}
              input={
                <PbListInput
                  value={customerFears}
                  onChange={setCustomerFears}
                  placeholder="e.g. wasting money on something that doesn't work — press Enter after each"
                />
              }
            />
            <PbRow
              label="Customer frustrations"
              value={p?.customer_frustrations}
              editing={editing}
              input={
                <PbListInput
                  value={customerFrustrations}
                  onChange={setCustomerFrustrations}
                  placeholder="e.g. slow delivery times, confusing pricing — press Enter after each"
                />
              }
            />
            <PbRow
              label="Customer aspirations"
              value={p?.customer_aspirations}
              editing={editing}
              input={
                <PbListInput
                  value={customerAspirations}
                  onChange={setCustomerAspirations}
                  placeholder="e.g. running a business that runs without them — press Enter after each"
                />
              }
            />
            <PbRow
              label="Reasons customers hesitate"
              value={p?.customer_hesitations}
              editing={editing}
              input={
                <PbListInput
                  value={customerHesitations}
                  onChange={setCustomerHesitations}
                  placeholder="e.g. not sure it's worth the price, want to compare options first. Distinct from objections, these are reasons they stall rather than refuse — press Enter after each"
                />
              }
            />
            <PbRow
              label="Common questions customers ask"
              value={p?.common_questions}
              editing={editing}
              input={
                <PbListInput
                  value={commonQuestions}
                  onChange={setCommonQuestions}
                  placeholder="e.g. is this safe for sensitive skin?, how long does shipping take? — press Enter after each"
                />
              }
            />
            <PbRow
              label="Buying triggers"
              value={p?.buying_triggers}
              editing={editing}
              input={
                <PbListInput
                  value={buyingTriggers}
                  onChange={setBuyingTriggers}
                  placeholder="e.g. seeing a visible result, a limited-time offer — press Enter after each"
                />
              }
            />
            <PbRow
              label="Words/phrases to avoid"
              value={p?.words_to_avoid}
              editing={editing}
              input={
                <PbListInput
                  value={wordsToAvoid}
                  onChange={setWordsToAvoid}
                  placeholder="e.g. cheap, miracle, revolutionary — press Enter after each"
                />
              }
            />
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Competitor handles
              </div>
              {!editing ? (
                <div
                  style={{
                    fontSize: 13,
                    color: (p?.competitor_handles ?? []).filter(Boolean).length > 0 ? '#111' : '#bbb',
                  }}
                >
                  {(p?.competitor_handles ?? [])
                    .filter(Boolean)
                    .map((c) => `@${c}`)
                    .join(', ') || '—'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {competitors.map((c, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 13, color: '#999' }}>@</span>
                      <PbInput
                        value={c}
                        onChange={(v) => {
                          const cp = [...competitors];
                          cp[i] = v;
                          setCompetitors(cp);
                        }}
                        placeholder={['e.g. competitor_brand', 'e.g. aspirational_brand', 'e.g. another_brand'][i]}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </PbSection>

          {/* Business Pulse — a separate, always-editable surface (own save button,
          own load/save calls) nested here rather than given its own top-level
          nav destination. It renders its own header/subtitle, so it isn't
          wrapped in a titled PbSection like the sections below (that would
          duplicate the heading) — just contained so its internal
          height:'100%' resolves against this box instead of the full page. */}
          <div
            id={pbSectionId('Business Pulse')}
            style={{
              border: '1px solid #edecea',
              borderRadius: 14,
              marginBottom: 20,
              minHeight: 560,
              background: '#fff',
              overflow: 'hidden',
              scrollMarginTop: 84,
            }}
          >
            <BusinessPulsePanel />
          </div>

          {/* Language & Region */}
          <PbSection title="Language & Region">
            <div style={{ marginBottom: 12 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Languages
              </div>
              {!editing ? (
                <div style={{ fontSize: 13, color: (p?.languages ?? []).length > 0 ? '#111' : '#bbb' }}>
                  {(p?.languages ?? []).join(', ') || '—'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {ALL_LANGS.map((l) => (
                    <PbChip
                      key={l}
                      label={l}
                      active={languages.includes(l)}
                      onClick={() => pbTgl(languages, setLanguages, l)}
                    />
                  ))}
                </div>
              )}
            </div>
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Region / market
              </div>
              {!editing ? (
                <div style={{ fontSize: 13, color: regDisplay.length > 0 ? '#111' : '#bbb' }}>
                  {regDisplay.join(', ') || '—'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {ALL_REGIONS.map((r) => (
                    <PbChip key={r} label={r} active={region.includes(r)} onClick={() => pbTgl(region, setRegion, r)} />
                  ))}
                </div>
              )}
            </div>
          </PbSection>

          {/* Guardrails */}
          <PbSection title="Guardrails">
            <PbRow
              label="Topics to avoid"
              value={p?.guardrails?.avoid_topics}
              editing={editing}
              input={<PbInput value={avoidTopics} onChange={setAvoidTopics} placeholder="e.g. Politics, religion..." />}
              tooltip="Subjects the AI will never bring up or reference — e.g. competitor names, sensitive social issues, or off-brand themes"
            />
            <PbRow
              label="Banned words / phrases"
              value={p?.guardrails?.banned_words}
              editing={editing}
              input={<PbInput value={bannedWords} onChange={setBannedWords} placeholder="Comma separated" />}
              tooltip="Specific words or phrases that must never appear in generated content — e.g. informal slang, competitor brand names, or legally restricted terms"
            />
            <PbRow
              label="Emoji usage"
              value={p?.guardrails?.emoji_usage}
              editing={editing}
              input={<PbInput value={emojiUsage} onChange={setEmojiUsage} placeholder="e.g. Minimal, 1–2 per post" />}
              tooltip="Tell the AI how liberally to use emojis — e.g. 'None', 'Minimal (1–2)', 'Moderate', or 'Heavy'"
            />
            <PbRow
              label="Max hashtags"
              value={p?.guardrails?.max_hashtags}
              editing={editing}
              input={<PbInput value={maxHash} onChange={setMaxHash} placeholder="e.g. 5" />}
              tooltip="The maximum number of hashtags the AI should add per post — helps avoid spam-like posts on platforms like LinkedIn"
            />
            <PbRow
              label="Compliance notes"
              value={p?.guardrails?.compliance_notes}
              editing={editing}
              input={
                <PbInput
                  value={compliance}
                  onChange={setCompliance}
                  placeholder="Any regulatory or legal notes..."
                  textarea
                />
              }
              tooltip="Any legal, regulatory, or industry-specific rules the AI must follow — e.g. 'Always include pricing disclaimers' or 'Do not make medical claims'"
            />
          </PbSection>

          {/* CTAs */}
          <PbSection title="Call to Action">
            <div style={{ marginBottom: 12 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                CTA styles
                <BrandTooltip
                  title="The types of calls-to-action the AI should use — e.g. 'Shop Now', 'Learn More', 'Book a Call'. Keeps your posts action-oriented and consistent."
                  arrow
                  placement="right"
                >
                  <span style={{ display: 'inline-flex', cursor: 'help', marginLeft: 4 }}>
                    <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="#bbb" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 16v-4M12 8h.01" />
                    </svg>
                  </span>
                </BrandTooltip>
              </div>
              {!editing ? (
                <div style={{ fontSize: 13, color: (p?.cta_styles ?? []).length > 0 ? '#111' : '#bbb' }}>
                  {(p?.cta_styles ?? []).join(', ') || '—'}
                </div>
              ) : (
                <div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                    {ALL_CTA.map((c) => (
                      <PbChip
                        key={c}
                        label={c}
                        active={ctaStyles.includes(c)}
                        onClick={() => pbTgl(ctaStyles, setCtaStyles, c)}
                      />
                    ))}
                  </div>

                  {/* Display selected CTAs (including custom ones) */}
                  {ctaStyles.length > 0 && (
                    <div style={{ marginBottom: 12 }}>
                      <div
                        style={{
                          fontSize: 10,
                          fontWeight: 600,
                          color: '#666',
                          textTransform: 'uppercase',
                          letterSpacing: 0.5,
                          marginBottom: 6,
                        }}
                      >
                        Selected CTAs (click to remove)
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {ctaStyles.map((c) => (
                          <PbChip key={c} label={c} active={true} onClick={() => removeCtaPlaybook(c)} />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Add custom CTA input */}
                  <div>
                    <div
                      style={{
                        fontSize: 10,
                        fontWeight: 600,
                        color: '#666',
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                        marginBottom: 6,
                      }}
                    >
                      Add custom CTA
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <PbInput
                        value={customCta}
                        onChange={setCustomCta}
                        placeholder="e.g., Get 20% off today"
                        onKeyDown={(e: React.KeyboardEvent) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCustomCtaPlaybook();
                          }
                        }}
                      />
                      <button
                        onClick={addCustomCtaPlaybook}
                        style={{
                          padding: '8px 16px',
                          backgroundColor: '#CD1B78',
                          color: 'white',
                          border: 'none',
                          borderRadius: 6,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <PbRow
              label="Default link"
              value={p?.default_link}
              editing={editing}
              input={<PbInput value={defaultLink} onChange={setDefaultLink} placeholder="https://..." />}
              tooltip="The URL appended to posts when no specific link is provided — e.g. your homepage or a campaign landing page"
            />
          </PbSection>

          {/* Posting & Workflow */}
          <PbSection title="Posting & Workflow">
            <div style={{ marginBottom: 12 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Posting cadence
                <BrandTooltip
                  title="How often you want to post — the Auto tab generates new posts at this pace"
                  arrow
                  placement="right"
                >
                  <span style={{ display: 'inline-flex', cursor: 'help', marginLeft: 4 }}>
                    <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="#bbb" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 16v-4M12 8h.01" />
                    </svg>
                  </span>
                </BrandTooltip>
              </div>
              {!editing ? (
                <div style={{ fontSize: 13, color: p?.posting_cadence ? '#111' : '#bbb' }}>
                  {p?.posting_cadence || '—'}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {ALL_CADENCE.map((c) => (
                    <PbChip
                      key={c}
                      label={c}
                      active={cadence === c}
                      onClick={() => setCadence(c === cadence ? '' : c)}
                    />
                  ))}
                </div>
              )}
            </div>
            <div>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Approval workflow
                <BrandTooltip
                  title="Review first: every post waits in Drafts for you. Auto-publish / Hybrid: posts the Auto tab creates on its own are scheduled at your preferred posting time without review. Posts you create yourself always wait as drafts."
                  arrow
                  placement="right"
                >
                  <span style={{ display: 'inline-flex', cursor: 'help', marginLeft: 4 }}>
                    <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="#bbb" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 16v-4M12 8h.01" />
                    </svg>
                  </span>
                </BrandTooltip>
              </div>
              {!editing ? (
                <div style={{ fontSize: 13, color: p?.approval_workflow ? '#111' : '#bbb' }}>
                  {p?.approval_workflow ? approvalLabel(p.approval_workflow) : '—'}
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {ALL_APPROVAL.map((a) => (
                      <PbChip
                        key={a.value}
                        label={a.label}
                        active={approval === a.value}
                        onClick={() => setApproval(a.value === approval ? '' : a.value)}
                      />
                    ))}
                  </div>
                  {approval && (
                    <div style={{ fontSize: 12, color: '#888', marginTop: 6 }}>
                      {ALL_APPROVAL.find((a) => a.value === approval)?.desc}
                    </div>
                  )}
                </>
              )}
            </div>
            <div style={{ marginTop: 12 }}>
              <div
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: '#999',
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  marginBottom: 8,
                }}
              >
                Posting times
              </div>
              {!editing ? (
                <div style={{ fontSize: 13, color: '#111' }}>
                  {describePostingTimes(p?.posting_time_mode, p?.posting_time_prefs)}
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {POSTING_TIME_MODES.map((m) => (
                      <PbChip
                        key={m.value}
                        label={m.label}
                        active={(postingTimeMode || 'ai') === m.value}
                        onClick={() => setPostingTimeMode(m.value)}
                      />
                    ))}
                  </div>
                  {postingTimeMode === 'general' && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                      {POSTING_TIME_SLOTS.map((slot) => (
                        <PbChip
                          key={slot}
                          label={slot}
                          active={slotsOf(postingTimePrefs.general).includes(slot)}
                          onClick={() =>
                            setPostingTimePrefs((prev) => ({ ...prev, general: toggleSlot(prev.general, slot) }))
                          }
                        />
                      ))}
                    </div>
                  )}
                  {postingTimeMode === 'custom' &&
                    Object.entries(TONE_PLATFORM_LABELS).map(([pl, label]) => (
                      <div key={pl} style={{ marginTop: 8 }}>
                        <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>{label}</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {POSTING_TIME_SLOTS.map((slot) => (
                            <PbChip
                              key={slot}
                              label={slot}
                              active={slotsOf(postingTimePrefs[pl]).includes(slot)}
                              onClick={() =>
                                setPostingTimePrefs((prev) => ({ ...prev, [pl]: toggleSlot(prev[pl], slot) }))
                              }
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  <div style={{ fontSize: 12, color: '#888', marginTop: 6 }}>
                    Used as the default time when you schedule a post, and when Auto-publish schedules posts for you.
                  </div>
                </>
              )}
            </div>
          </PbSection>

          <PbSection title="Notifications">
            <PlaybookNotifications profile={profile} onProfileUpdate={onProfileUpdate} />
          </PbSection>

          <PbSection title="Visual Style">
            <div style={{ marginBottom: 8, fontSize: 12.5, color: '#888' }}>
              Up to 3 styles — Uri rotates through them when generating images.
            </div>
            {!editing ? (
              <>
                {/* Custom guides (V1 or V2) take priority over library styles at
                generation time — if either is selected, the library styles below
                are never actually used, so show the guides here instead, not the
                stale library-style cards from before a guide was selected. This
                is always the Default (brand-wide fallback) — see the summary
                line below for which platforms, if any, use something else. */}
                {(p?.selected_custom_guides_v2?.length ?? 0) > 0 || (p?.selected_custom_guides?.length ?? 0) > 0 ? (
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {previewGuidesV2.map((g) => (
                      <CustomGuideV2PreviewCard key={g.id} guide={g} compact />
                    ))}
                    {previewGuidesV1.map((g) => (
                      <CustomGuidePreviewCard key={g.id} guide={g} compact />
                    ))}
                  </div>
                ) : p?.style_selections && p.style_selections.length > 0 ? (
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {p.style_selections.map((slug) => {
                      const s = getStyle(slug);
                      if (!s) return null;
                      const [from, to] = s.gradient;
                      return <PlaybookStyleCard key={slug} s={s} from={from} to={to} />;
                    })}
                  </div>
                ) : (
                  <div style={{ fontSize: 13, color: '#bbb' }}>—</div>
                )}
                {(() => {
                  const customizedPlatforms = STYLE_PLATFORM_TABS.filter(
                    (t) =>
                      t.key !== 'default' &&
                      ((p?.style_selections_by_platform?.[t.key]?.length ?? 0) > 0 ||
                        (p?.selected_custom_guides_by_platform?.[t.key]?.length ?? 0) > 0 ||
                        (p?.selected_custom_guides_v2_by_platform?.[t.key]?.length ?? 0) > 0)
                  );
                  if (customizedPlatforms.length === 0) return null;
                  return (
                    <div style={{ fontSize: 12, color: '#888', marginTop: 8 }}>
                      {customizedPlatforms.map((t) => t.label).join(', ')} — using a different style than the Default
                      shown above. Edit to see or change.
                    </div>
                  );
                })()}
              </>
            ) : (
              <div>
                {/* Per-platform tabs — 'default' is the brand-wide fallback used
                by any platform below that has nothing of its own. Switching
                tabs swaps what styleSelections/selectedCustomGuides(V2) hold
                (see loadStyleTab) — everything below (the badge, the
                gallery) is already reading whichever tab is active, no
                further wiring needed. */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                  {STYLE_PLATFORM_TABS.map((tab) => {
                    const hasOverride =
                      tab.key !== 'default' &&
                      ((profile?.style_selections_by_platform?.[tab.key]?.length ?? 0) > 0 ||
                        (profile?.selected_custom_guides_by_platform?.[tab.key]?.length ?? 0) > 0 ||
                        (profile?.selected_custom_guides_v2_by_platform?.[tab.key]?.length ?? 0) > 0);
                    return (
                      <div key={tab.key} style={{ position: 'relative' }}>
                        <PbChip
                          label={tab.label}
                          active={activeStyleTab === tab.key}
                          onClick={() => handleStyleTabSwitch(tab.key)}
                        />
                        {hasOverride && (
                          <span
                            title={`${tab.label} has its own style, different from your Default`}
                            style={{
                              position: 'absolute',
                              top: -3,
                              right: -3,
                              width: 8,
                              height: 8,
                              borderRadius: 99,
                              background: '#C2185B',
                              border: '1.5px solid #fff',
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                <div style={{ fontSize: 12, color: '#888', marginBottom: 10, lineHeight: 1.5 }}>
                  {activeStyleTab === 'default' ? (
                    'Your Default — used for any platform below that hasn’t been customized.'
                  ) : (
                    <>
                      {styleSelections.length > 0 ||
                      selectedCustomGuides.length > 0 ||
                      selectedCustomGuidesV2.length > 0 ? (
                        <>
                          {STYLE_PLATFORM_TABS.find((t) => t.key === activeStyleTab)?.label} uses its own style below,
                          instead of your Default.{' '}
                          <button
                            onClick={() => {
                              setStyleSelections([]);
                              handleCustomGuideChange([]);
                              handleCustomGuideV2Change([]);
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#C2185B',
                              fontWeight: 600,
                              cursor: 'pointer',
                              textDecoration: 'underline',
                              padding: 0,
                              fontSize: 12,
                            }}
                          >
                            Remove override, use Default instead
                          </button>
                        </>
                      ) : (
                        <>
                          Not customized — {STYLE_PLATFORM_TABS.find((t) => t.key === activeStyleTab)?.label} currently
                          uses your Default. Pick styles or guides below to use something different just for{' '}
                          {STYLE_PLATFORM_TABS.find((t) => t.key === activeStyleTab)?.label}.
                        </>
                      )}
                    </>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <span
                    style={{
                      background:
                        styleSelections.length + selectedCustomGuides.length + selectedCustomGuidesV2.length > 0
                          ? '#C2185B'
                          : '#e5e7eb',
                      color:
                        styleSelections.length + selectedCustomGuides.length + selectedCustomGuidesV2.length > 0
                          ? '#fff'
                          : '#6b7280',
                      borderRadius: 99,
                      padding: '2px 10px',
                      fontSize: 11.5,
                      fontWeight: 600,
                    }}
                  >
                    {styleSelections.length + selectedCustomGuides.length + selectedCustomGuidesV2.length}/3 selected
                  </span>
                  {(styleSelections.length > 0 ||
                    selectedCustomGuides.length > 0 ||
                    selectedCustomGuidesV2.length > 0) && (
                    <button
                      onClick={() => {
                        setStyleSelections([]);
                        handleCustomGuideChange([]);
                        handleCustomGuideV2Change([]);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        fontSize: 11.5,
                        color: '#9ca3af',
                        cursor: 'pointer',
                        textDecoration: 'underline',
                        padding: 0,
                      }}
                    >
                      Clear all
                    </button>
                  )}
                </div>
                <StylePickerGallery
                  industry={industry || p?.industry || 'general_other'}
                  selected={styleSelections}
                  onChange={handleStyleSelectionChange}
                  selectedCustomGuides={selectedCustomGuides}
                  onCustomGuideChange={handleCustomGuideChange}
                  selectedCustomGuidesV2={selectedCustomGuidesV2}
                  onCustomGuideV2Change={handleCustomGuideV2Change}
                  brandId={profile?.id}
                />
              </div>
            )}
          </PbSection>

          <PbSection title="Visual Styles — Ads">
            <div style={{ marginBottom: 10, fontSize: 12.5, color: '#888' }}>
              Pick up to 3 — Jane tries your picks first whenever they're eligible for the campaign, before falling back
              to whatever the corpus ranks best.
            </div>
            {adFormats.length === 0 ? (
              <div style={{ fontSize: 13, color: '#bbb' }}>—</div>
            ) : (
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
                {[...adFormats]
                  .sort((a, b) => {
                    const rank = { live: 0, built: 1, planned: 2 } as const;
                    return rank[a.status] - rank[b.status];
                  })
                  .map((f) => {
                    const adFormatSelections = profile?.ad_format_selections ?? [];
                    const isSelected = adFormatSelections.includes(f.format_id);
                    return (
                      <AdFormatGalleryCard
                        key={f.format_id}
                        format={f}
                        isSelected={isSelected}
                        onToggleSelect={() => handleAdFormatToggle(f.format_id)}
                        selectionDisabled={!isSelected && adFormatSelections.length >= 3}
                      />
                    );
                  })}
              </div>
            )}
          </PbSection>

          <PbSection title="Typography">
            <style>{`@import url('${GOOGLE_FONTS_URL}');`}</style>
            <div style={{ marginBottom: 12, fontSize: 12.5, color: '#888' }}>
              Control the visual hierarchy of text on images.
            </div>

            {!editing ? (
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {/* Primary Font Display */}
                {p?.primary_font && getFont(p.primary_font) && (
                  <div>
                    <div
                      style={{
                        fontSize: 10,
                        color: '#999',
                        marginBottom: 4,
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                      }}
                    >
                      Primary (Headlines)
                    </div>
                    {(() => {
                      const f = getFont(p.primary_font)!;
                      return (
                        <div
                          style={{ borderRadius: 10, overflow: 'hidden', border: '1.5px solid #f0ede8', width: 200 }}
                        >
                          <div
                            style={{
                              height: 64,
                              background: '#f9f9fb',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderBottom: '1px solid #f0eef8',
                            }}
                          >
                            <span style={{ fontFamily: f.fontFamily, fontSize: 20, color: '#0d0e0f' }}>
                              {f.previewText}
                            </span>
                          </div>
                          <div style={{ padding: '6px 10px' }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: '#111' }}>{f.name}</div>
                            <div style={{ fontSize: 10.5, color: '#888', marginTop: 2, lineHeight: 1.3 }}>
                              {f.description}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Primary Custom Font Display */}
                {p?.primary_custom_font_selected_url &&
                  (() => {
                    const font = (p.primary_custom_fonts ?? []).find(
                      (f) => f.url === p.primary_custom_font_selected_url
                    );
                    if (!font) return null;
                    return (
                      <div>
                        <div
                          style={{
                            fontSize: 10,
                            color: '#999',
                            marginBottom: 4,
                            textTransform: 'uppercase',
                            letterSpacing: 0.5,
                          }}
                        >
                          Primary (Headlines) — Custom
                        </div>
                        <div
                          style={{ borderRadius: 10, overflow: 'hidden', border: '1.5px solid #f0ede8', width: 200 }}
                        >
                          <div
                            style={{
                              height: 64,
                              background: '#f9f9fb',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderBottom: '1px solid #f0eef8',
                            }}
                          >
                            <FaCheckCircle size={22} color="#C2185B" />
                          </div>
                          <div style={{ padding: '6px 10px' }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: '#111' }}>{font.filename}</div>
                            <div style={{ fontSize: 10.5, color: '#888', marginTop: 2, lineHeight: 1.3 }}>
                              {font.analysis?.overall_feel || 'Uploaded font'}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                {/* Secondary Font Display */}
                {p?.secondary_font && getFont(p.secondary_font) && (
                  <div>
                    <div
                      style={{
                        fontSize: 10,
                        color: '#999',
                        marginBottom: 4,
                        textTransform: 'uppercase',
                        letterSpacing: 0.5,
                      }}
                    >
                      Secondary (Body)
                    </div>
                    {(() => {
                      const f = getFont(p.secondary_font)!;
                      return (
                        <div
                          style={{ borderRadius: 10, overflow: 'hidden', border: '1.5px solid #f0ede8', width: 200 }}
                        >
                          <div
                            style={{
                              height: 64,
                              background: '#f9f9fb',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderBottom: '1px solid #f0eef8',
                            }}
                          >
                            <span style={{ fontFamily: f.fontFamily, fontSize: 20, color: '#0d0e0f' }}>
                              {f.previewText}
                            </span>
                          </div>
                          <div style={{ padding: '6px 10px' }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: '#111' }}>{f.name}</div>
                            <div style={{ fontSize: 10.5, color: '#888', marginTop: 2, lineHeight: 1.3 }}>
                              {f.description}
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Secondary Custom Font Display */}
                {p?.secondary_custom_font_selected_url &&
                  (() => {
                    const font = (p.secondary_custom_fonts ?? []).find(
                      (f) => f.url === p.secondary_custom_font_selected_url
                    );
                    if (!font) return null;
                    return (
                      <div>
                        <div
                          style={{
                            fontSize: 10,
                            color: '#999',
                            marginBottom: 4,
                            textTransform: 'uppercase',
                            letterSpacing: 0.5,
                          }}
                        >
                          Secondary (Body) — Custom
                        </div>
                        <div
                          style={{ borderRadius: 10, overflow: 'hidden', border: '1.5px solid #f0ede8', width: 200 }}
                        >
                          <div
                            style={{
                              height: 64,
                              background: '#f9f9fb',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderBottom: '1px solid #f0eef8',
                            }}
                          >
                            <FaCheckCircle size={22} color="#C2185B" />
                          </div>
                          <div style={{ padding: '6px 10px' }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: '#111' }}>{font.filename}</div>
                            <div style={{ fontSize: 10.5, color: '#888', marginTop: 2, lineHeight: 1.3 }}>
                              {font.analysis?.overall_feel || 'Uploaded font'}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                {!p?.primary_font &&
                  !p?.secondary_font &&
                  !p?.primary_custom_font_selected_url &&
                  !p?.secondary_custom_font_selected_url && <div style={{ fontSize: 13, color: '#bbb' }}>—</div>}
              </div>
            ) : (
              <div>
                {/* Primary Font Selector */}
                <div style={{ marginBottom: 20 }}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: '#999',
                      textTransform: 'uppercase',
                      letterSpacing: 0.5,
                      marginBottom: 8,
                    }}
                  >
                    Primary Font (Headlines)
                  </div>
                  {primaryFont && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                      <span
                        style={{
                          background: '#C2185B',
                          color: '#fff',
                          borderRadius: 99,
                          padding: '2px 10px',
                          fontSize: 11.5,
                          fontWeight: 600,
                        }}
                      >
                        {getFont(primaryFont)?.name} selected
                      </span>
                      <button
                        onClick={() => setPrimaryFont('')}
                        style={{
                          background: 'none',
                          border: 'none',
                          fontSize: 11.5,
                          color: '#9ca3af',
                          cursor: 'pointer',
                          textDecoration: 'underline',
                          padding: 0,
                        }}
                      >
                        Clear
                      </button>
                    </div>
                  )}
                  <FontPickerGallery
                    selected={primaryFont}
                    onChange={setPrimaryFont}
                    customFonts={primaryCustomFonts}
                    selectedCustomFontUrl={primaryCustomFontSelectedUrl}
                    onSelectCustomFont={setPrimaryCustomFontSelectedUrl}
                    onCustomFontUpload={(data) => {
                      const entry: CustomFontEntry = {
                        url: data.fontUrl,
                        filename: data.filename,
                        analysis: data.analysis,
                        directive: data.promptDirective,
                      };
                      setPrimaryCustomFonts((prev) => [...prev, entry]);
                      setPrimaryCustomFontSelectedUrl(entry.url);
                    }}
                  />
                </div>

                {/* Secondary Font Selector */}
                <div>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: '#999',
                      textTransform: 'uppercase',
                      letterSpacing: 0.5,
                      marginBottom: 8,
                    }}
                  >
                    Secondary Font (Body Text)
                  </div>
                  {secondaryFont && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                      <span
                        style={{
                          background: '#C2185B',
                          color: '#fff',
                          borderRadius: 99,
                          padding: '2px 10px',
                          fontSize: 11.5,
                          fontWeight: 600,
                        }}
                      >
                        {getFont(secondaryFont)?.name} selected
                      </span>
                      <button
                        onClick={() => setSecondaryFont('')}
                        style={{
                          background: 'none',
                          border: 'none',
                          fontSize: 11.5,
                          color: '#9ca3af',
                          cursor: 'pointer',
                          textDecoration: 'underline',
                          padding: 0,
                        }}
                      >
                        Clear
                      </button>
                    </div>
                  )}
                  <FontPickerGallery
                    selected={secondaryFont}
                    onChange={setSecondaryFont}
                    customFonts={secondaryCustomFonts}
                    selectedCustomFontUrl={secondaryCustomFontSelectedUrl}
                    onSelectCustomFont={setSecondaryCustomFontSelectedUrl}
                    onCustomFontUpload={(data) => {
                      const entry: CustomFontEntry = {
                        url: data.fontUrl,
                        filename: data.filename,
                        analysis: data.analysis,
                        directive: data.promptDirective,
                      };
                      setSecondaryCustomFonts((prev) => [...prev, entry]);
                      setSecondaryCustomFontSelectedUrl(entry.url);
                    }}
                  />
                </div>
              </div>
            )}
          </PbSection>

          {/* Hidden on prod. */}
          {!IS_PRODUCTION && (
            <>
              {/* V3 Enhanced Prompts */}
              <PbSection title="Enhanced Image Prompts (V3)">
                <div style={{ marginBottom: 12, fontSize: 12.5, color: '#888', lineHeight: 1.6 }}>
                  Our new 10-block prompt system for richer, more detailed images. Includes expanded aesthetic
                  vocabulary, better African representation, enhanced product preservation, and 100+ safety rules.
                </div>
                {!editing ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <div
                      style={{
                        background: p?.use_v3_prompts ? 'linear-gradient(135deg, #C2185B, #8E1545)' : '#e5e7eb',
                        color: p?.use_v3_prompts ? '#fff' : '#6b7280',
                        borderRadius: 8,
                        padding: '8px 16px',
                        fontSize: 12.5,
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      {p?.use_v3_prompts ? (
                        <>
                          <span>✨</span>
                          <span>V3 Enabled</span>
                        </>
                      ) : (
                        <>
                          <span>V2 Standard</span>
                        </>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: '#666' }}>
                      {p?.use_v3_prompts
                        ? 'Using V3 10-block architecture with enhanced vocabulary'
                        : 'Using V2 6-section prompt system'}
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <button
                      onClick={async () => {
                        const newValue = !(p?.use_v3_prompts ?? false);
                        try {
                          const response = await V3Service.toggleV3(newValue);
                          if (response.status && response.responseData) {
                            if (onProfileUpdate && p) {
                              onProfileUpdate({ ...p, use_v3_prompts: newValue });
                            }
                            ToastService.showToast(
                              newValue ? '✨ V3 Enhanced Prompts Enabled!' : 'Switched to V2 Standard Prompts',
                              ToastTypeEnum.Success
                            );
                            posthog.capture('v3_toggle_changed', { enabled: newValue, location: 'playbook' });
                          } else {
                            throw new Error(response.responseMessage || 'Failed to toggle V3');
                          }
                        } catch (error) {
                          console.error('[Playbook] V3 toggle failed:', error);
                          ToastService.showToast('Failed to update V3 setting. Please try again.', ToastTypeEnum.Error);
                        }
                      }}
                      style={{
                        background: p?.use_v3_prompts ? 'linear-gradient(135deg, #C2185B, #8E1545)' : '#e5e7eb',
                        color: p?.use_v3_prompts ? '#fff' : '#111',
                        border: 'none',
                        borderRadius: 8,
                        padding: '12px 20px',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        transition: 'all 0.2s',
                        alignSelf: 'flex-start',
                      }}
                    >
                      {p?.use_v3_prompts ? (
                        <>
                          <span>✨</span>
                          <span>V3 Enabled</span>
                          <span style={{ fontSize: 11, opacity: 0.8 }}>(Click to disable)</span>
                        </>
                      ) : (
                        <>
                          <span>Enable V3</span>
                          <span style={{ fontSize: 11, opacity: 0.7 }}>(Recommended)</span>
                        </>
                      )}
                    </button>
                    <div style={{ fontSize: 11.5, color: '#666', lineHeight: 1.5 }}>
                      {p?.use_v3_prompts
                        ? 'V3 is active. All future image generations will use the enhanced 10-block prompt system.'
                        : 'Enable V3 for richer prompts with better quality, cultural sensitivity, and product preservation.'}
                    </div>
                  </div>
                )}
                {p?.use_v3_prompts && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: 12,
                      background: '#F7F7FD',
                      border: '1px solid #E0DEF7',
                      borderRadius: 8,
                      fontSize: 11.5,
                      color: '#555',
                      lineHeight: 1.6,
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: 6, color: '#C2185B' }}>✨ V3 Enhancements Active:</div>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      <li>10-block prompt architecture (vs. 6-section)</li>
                      <li>400+ aesthetic vocabulary terms (vs. ~150)</li>
                      <li>11-dimensional style system with parametric control</li>
                      <li>100+ context-aware safety & exclusion rules</li>
                      <li>Enhanced African realism vocabulary for authentic representation</li>
                      <li>Improved product preservation with forensic analysis</li>
                    </ul>
                  </div>
                )}
              </PbSection>
            </>
          )}

          {/* Hidden on prod. */}
          {!IS_PRODUCTION && (
            <>
              {/* Canvas Editor Toggle */}
              <PbSection title="Canvas Editor (Beta)">
                <p style={{ fontSize: 13.5, color: '#555', lineHeight: 1.6, marginBottom: 16 }}>
                  Enable advanced post editing with drag-drop layers, text editing, and multi-format export
                </p>
                {p && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                      <div
                        style={{
                          background: p?.canvas_editor_enabled
                            ? 'linear-gradient(135deg, #EA580C, #C2410C)'
                            : '#e5e7eb',
                          color: p?.canvas_editor_enabled ? '#fff' : '#6b7280',
                          borderRadius: 8,
                          padding: '8px 16px',
                          fontSize: 12.5,
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        {p?.canvas_editor_enabled ? (
                          <>
                            <span>✨</span>
                            <span>Canvas Enabled</span>
                          </>
                        ) : (
                          <span>Disabled</span>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={async () => {
                        const newValue = !(p?.canvas_editor_enabled ?? false);
                        console.log('🎨 Canvas Editor Toggle:', {
                          currentValue: p?.canvas_editor_enabled,
                          newValue,
                          profileData: p,
                        });
                        try {
                          const updatedProfile = { ...p, canvas_editor_enabled: newValue };
                          console.log('🎨 Saving profile:', updatedProfile);
                          const response = await BrandProfileService.save(updatedProfile);
                          console.log('🎨 Save response:', response);
                          if (response.status) {
                            onProfileUpdate({ ...p, canvas_editor_enabled: newValue });
                            ToastService.showToast(
                              newValue ? '✨ Canvas Editor Enabled!' : 'Canvas Editor Disabled',
                              ToastTypeEnum.Success
                            );
                            posthog.capture('canvas_editor_toggle', { enabled: newValue });
                          } else {
                            console.error('🎨 Save failed - response.status is false:', response);
                            ToastService.showToast(
                              'Failed to save: ' + (response.responseMessage || 'Unknown error'),
                              ToastTypeEnum.Error
                            );
                          }
                        } catch (error) {
                          console.error('🎨 Canvas Editor save error:', error);
                          ToastService.showToast('Failed to update Canvas Editor setting', ToastTypeEnum.Error);
                        }
                      }}
                      style={{
                        background: p?.canvas_editor_enabled ? 'linear-gradient(135deg, #EA580C, #C2410C)' : '#e5e7eb',
                        color: p?.canvas_editor_enabled ? '#fff' : '#111',
                        border: 'none',
                        borderRadius: 8,
                        padding: '12px 20px',
                        fontSize: 13,
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        transition: 'all 0.2s',
                        alignSelf: 'flex-start',
                      }}
                    >
                      {p?.canvas_editor_enabled ? (
                        <>
                          <span>✨</span>
                          <span>Canvas Enabled</span>
                          <span style={{ fontSize: 11, opacity: 0.8 }}>(Click to disable)</span>
                        </>
                      ) : (
                        <>
                          <span>Enable Canvas Editor</span>
                          <span style={{ fontSize: 11, opacity: 0.7 }}>(Beta)</span>
                        </>
                      )}
                    </button>
                    <div style={{ fontSize: 11.5, color: '#666', lineHeight: 1.5 }}>
                      {p?.canvas_editor_enabled
                        ? 'Canvas Editor is active. Generated posts will have editable layers for text, logo, and background.'
                        : 'Enable Canvas Editor to edit posts with drag-drop layers and export to multiple aspect ratios.'}
                    </div>
                  </div>
                )}
                {p?.canvas_editor_enabled && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: 12,
                      background: '#FFF7ED',
                      border: '1px solid #FED7AA',
                      borderRadius: 8,
                      fontSize: 11.5,
                      color: '#555',
                      lineHeight: 1.6,
                    }}
                  >
                    <div style={{ fontWeight: 600, marginBottom: 6, color: '#EA580C' }}>✨ Canvas Editor Features:</div>
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      <li>Edit text content, fonts, colors, and positions</li>
                      <li>Drag & drop repositioning for all layers</li>
                      <li>Undo/redo support (50 operations)</li>
                      <li>Export to multiple formats (1:1, 9:16, 4:5, 16:9)</li>
                      <li>Layer management (show/hide, delete, reorder)</li>
                      <li>Visual editing without regenerating (saves credits)</li>
                    </ul>
                  </div>
                )}
              </PbSection>
            </>
          )}
        </SubPage>
      </PbEditContext.Provider>
    </PbUsedInContext.Provider>
  );
};

/* ── V3 Toggle Button Component ────────────────────────────────────────── */
const V3ToggleButton = () => {
  const [v3Enabled, setV3Enabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        const response = await V3Service.getStatus();
        if (response.status && response.responseData) {
          setV3Enabled(response.responseData.use_v3_prompts);
        }
      } catch (error) {
        console.error('[V3Toggle] Failed to fetch status:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchStatus();
  }, []);

  const handleToggle = async () => {
    setToggling(true);
    const newValue = !v3Enabled;
    try {
      const response = await V3Service.toggleV3(newValue);
      if (response.status && response.responseData) {
        setV3Enabled(newValue);
        ToastService.showToast(
          newValue ? '✨ V3 Enhanced Prompts Enabled!' : 'Switched to V2 Standard Prompts',
          ToastTypeEnum.Success
        );
        posthog.capture('v3_toggle_changed', { enabled: newValue, location: 'settings' });
      } else {
        throw new Error(response.responseMessage || 'Failed to toggle V3');
      }
    } catch (error) {
      console.error('[V3Toggle] Toggle failed:', error);
      ToastService.showToast('Failed to update V3 setting. Please try again.', ToastTypeEnum.Error);
    } finally {
      setToggling(false);
    }
  };

  if (loading) {
    return <div style={{ fontSize: 13, color: '#999' }}>Loading...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div
          style={{
            background: v3Enabled ? 'linear-gradient(135deg, #C2185B, #8E1545)' : '#e5e7eb',
            color: v3Enabled ? '#fff' : '#6b7280',
            borderRadius: 8,
            padding: '8px 16px',
            fontSize: 12.5,
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {v3Enabled ? (
            <>
              <span>✨</span>
              <span>V3 Enabled</span>
            </>
          ) : (
            <>
              <span>V2 Standard</span>
            </>
          )}
        </div>
        <div style={{ fontSize: 12, color: '#666' }}>
          {v3Enabled ? 'Using V3 10-block architecture' : 'Using V2 6-section prompts'}
        </div>
      </div>

      <button
        onClick={handleToggle}
        disabled={toggling}
        style={{
          padding: '11px 18px',
          borderRadius: 9,
          border: '1px solid #e5e3df',
          background: toggling ? '#f3f4f6' : '#fff',
          cursor: toggling ? 'not-allowed' : 'pointer',
          fontFamily: 'var(--wf)',
          fontSize: 13,
          fontWeight: 600,
          color: v3Enabled ? '#C2185B' : '#111',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          transition: 'all 0.2s',
        }}
      >
        {toggling ? (
          'Updating...'
        ) : v3Enabled ? (
          <>
            <span>Disable V3</span>
            <span style={{ fontSize: 11, color: '#999' }}>(Switch to V2)</span>
          </>
        ) : (
          <>
            <span>✨ Enable V3</span>
            <span style={{ fontSize: 11, color: '#999' }}>(Recommended)</span>
          </>
        )}
      </button>

      {v3Enabled && (
        <div
          style={{
            padding: 12,
            background: '#F7F7FD',
            border: '1px solid #E0DEF7',
            borderRadius: 8,
            fontSize: 11.5,
            color: '#555',
            lineHeight: 1.6,
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 6, color: '#C2185B' }}>✨ V3 Active</div>
          <div>
            Your next images will use the enhanced 10-block prompt system with better quality and cultural sensitivity.
          </div>
        </div>
      )}
    </div>
  );
};

const SettingsPage = ({
  onJane,
  brandName,
  onNavChange,
  onBillingTabChange,
  isMobile,
  onOpenSectionNav,
}: {
  onJane: () => void;
  brandName: string;
  onNavChange: (nav: string) => void;
  onBillingTabChange: (tab: 'overview' | 'credits' | 'payments' | 'plans') => void;
  isMobile?: boolean;
  onOpenSectionNav?: () => void;
}) => {
  const { userDetails } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  const handleChangePassword = async () => {
    setPasswordError('');
    setPasswordSuccess('');

    if (!oldPassword || !newPassword || !confirmPassword) {
      setPasswordError('All fields are required.');
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    if (oldPassword === newPassword) {
      setPasswordError('New password must be different from current password.');
      return;
    }

    setPasswordLoading(true);

    try {
      const res = await AuthService.changePassword({
        old_password: oldPassword,
        new_password: newPassword,
      });

      if (!res.status) {
        setPasswordError(res.responseMessage || 'Failed to change password.');
        return;
      }

      setPasswordSuccess('Password changed successfully!');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setShowPasswordForm(false);
        setPasswordSuccess('');
      }, 2000);
    } catch (err: unknown) {
      const e = err as { data?: { detail?: string; responseMessage?: string }; message?: string };
      setPasswordError(e?.data?.detail || e?.data?.responseMessage || e?.message || 'Failed to change password.');
    } finally {
      setPasswordLoading(false);
    }
  };

  // Settings' new sub-nav (Account/Security/Brand Profile) lands here with
  // ?anchor=X — those three are sections of this one page, not separate
  // destinations, same "scroll straight to it" fix as Connected Accounts'
  // Social/Ad Accounts sections.
  useEffect(() => {
    const anchor = searchParams?.get('anchor');
    if (!anchor) return;
    scrollToAndFlash(document.getElementById(`settings-section-${anchor}`));
  }, [searchParams]);

  return (
    <SubPage
      title="Settings"
      icon="settings"
      desc="Manage your account and brand preferences"
      onJane={onJane}
      isMobile={isMobile}
      onOpenSectionNav={onOpenSectionNav}
    >
      {/* Account Section */}
      <div
        id="settings-section-account"
        style={{ background: '#fff', borderRadius: 12, border: '1px solid #edecea', padding: 18, marginBottom: 12 }}
      >
        <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <I n="settings" s={16} c="#C2185B" />
          Account Settings
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={{ fontSize: 11, color: '#999', marginBottom: 4, fontWeight: 600 }}>NAME</div>
            <div style={{ fontSize: 13.5, color: '#333', fontWeight: 500 }}>
              {userDetails?.firstName || ''} {userDetails?.lastName || ''}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11, color: '#999', marginBottom: 4, fontWeight: 600 }}>EMAIL</div>
            <div style={{ fontSize: 13.5, color: '#333', fontWeight: 500 }}>{userDetails?.email || ''}</div>
          </div>
        </div>
      </div>

      {/* Security Section */}
      <div
        id="settings-section-security"
        style={{ background: '#fff', borderRadius: 12, border: '1px solid #edecea', padding: 18, marginBottom: 12 }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: showPasswordForm ? 14 : 0,
          }}
        >
          <h3 style={{ fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <I n="lock" s={16} c="#C2185B" />
            Security
          </h3>
          {userDetails?.hasPassword === false ? (
            // Signed up with Google — no password exists to "change" yet. The only
            // path to creating one is the same Forgot Password flow anyone uses to
            // reset an existing one; it works here too since it never checks whether
            // a password already existed, only that the email is real.
            <button
              onClick={() => router.push(`/forgot-password/?email=${encodeURIComponent(userDetails?.email ?? '')}`)}
              style={{
                padding: '6px 12px',
                borderRadius: 7,
                border: '1px solid #e5e3df',
                background: '#fff',
                cursor: 'pointer',
                fontFamily: 'var(--wf)',
                fontSize: 12,
                fontWeight: 600,
                color: '#C2185B',
              }}
            >
              Set a Password
            </button>
          ) : (
            <button
              onClick={() => setShowPasswordForm(!showPasswordForm)}
              style={{
                padding: '6px 12px',
                borderRadius: 7,
                border: '1px solid #e5e3df',
                background: showPasswordForm ? '#FDF2F8' : '#fff',
                cursor: 'pointer',
                fontFamily: 'var(--wf)',
                fontSize: 12,
                fontWeight: 600,
                color: '#C2185B',
              }}
            >
              {showPasswordForm ? 'Cancel' : 'Change Password'}
            </button>
          )}
        </div>

        {userDetails?.hasPassword === false && (
          <div style={{ marginTop: 14, fontSize: 12.5, color: '#888', lineHeight: 1.6 }}>
            You signed up with Google, so there's no password on this account yet. Set one to also be able to sign in
            with your email address — your Google sign-in keeps working either way.
          </div>
        )}

        {showPasswordForm && userDetails?.hasPassword !== false && (
          <div
            style={{ marginTop: 14, background: '#FAFAFA', padding: 16, borderRadius: 10, border: '1px solid #F0F0F0' }}
          >
            {passwordError && (
              <div
                style={{
                  background: '#FEF2F2',
                  color: '#DC2626',
                  padding: '10px 14px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  marginBottom: 14,
                  fontWeight: 500,
                  border: '1px solid #FEE2E2',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <I n="alert" s={14} c="#DC2626" />
                {passwordError}
              </div>
            )}
            {passwordSuccess && (
              <div
                style={{
                  background: '#F0FDF4',
                  color: '#16A34A',
                  padding: '10px 14px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  marginBottom: 14,
                  fontWeight: 500,
                  border: '1px solid #DCFCE7',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <I n="check" s={14} c="#16A34A" />
                {passwordSuccess}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div style={{ fontSize: 11, color: '#777', marginBottom: 7, fontWeight: 600, letterSpacing: '0.3px' }}>
                  CURRENT PASSWORD
                </div>
                <input
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 14px',
                    border: '1.5px solid #E5E7EB',
                    borderRadius: 9,
                    fontFamily: 'var(--wf)',
                    fontSize: 13.5,
                    fontWeight: 500,
                    outline: 'none',
                    transition: 'all 0.2s',
                    background: '#fff',
                  }}
                  placeholder="••••••••"
                  onFocus={(e) => (e.target.style.borderColor = '#C2185B')}
                  onBlur={(e) => (e.target.style.borderColor = '#E5E7EB')}
                />
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#777', marginBottom: 7, fontWeight: 600, letterSpacing: '0.3px' }}>
                  NEW PASSWORD
                </div>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 14px',
                    border: '1.5px solid #E5E7EB',
                    borderRadius: 9,
                    fontFamily: 'var(--wf)',
                    fontSize: 13.5,
                    fontWeight: 500,
                    outline: 'none',
                    transition: 'all 0.2s',
                    background: '#fff',
                  }}
                  placeholder="Minimum 8 characters"
                  onFocus={(e) => (e.target.style.borderColor = '#C2185B')}
                  onBlur={(e) => (e.target.style.borderColor = '#E5E7EB')}
                />
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#777', marginBottom: 7, fontWeight: 600, letterSpacing: '0.3px' }}>
                  CONFIRM NEW PASSWORD
                </div>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 14px',
                    border: '1.5px solid #E5E7EB',
                    borderRadius: 9,
                    fontFamily: 'var(--wf)',
                    fontSize: 13.5,
                    fontWeight: 500,
                    outline: 'none',
                    transition: 'all 0.2s',
                    background: '#fff',
                  }}
                  placeholder="Re-enter new password"
                  onFocus={(e) => (e.target.style.borderColor = '#C2185B')}
                  onBlur={(e) => (e.target.style.borderColor = '#E5E7EB')}
                />
              </div>
              <button
                onClick={handleChangePassword}
                disabled={passwordLoading}
                style={{
                  marginTop: 6,
                  padding: '11px 18px',
                  borderRadius: 9,
                  border: 'none',
                  background: passwordLoading ? '#E5E7EB' : 'linear-gradient(135deg, #C2185B, #E91E63)',
                  color: passwordLoading ? '#9CA3AF' : '#fff',
                  cursor: passwordLoading ? 'not-allowed' : 'pointer',
                  fontFamily: 'var(--wf)',
                  fontSize: 13.5,
                  fontWeight: 700,
                  transition: 'all 0.2s',
                  boxShadow: passwordLoading ? 'none' : '0 2px 8px rgba(194, 24, 91, 0.25)',
                }}
                onMouseEnter={(e) => {
                  if (!passwordLoading) {
                    e.currentTarget.style.transform = 'translateY(-1px)';
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(194, 24, 91, 0.35)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!passwordLoading) {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(194, 24, 91, 0.25)';
                  }
                }}
              >
                {passwordLoading ? 'Updating Password...' : 'Update Password'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Brand Settings */}
      <div
        id="settings-section-brand"
        style={{ background: '#fff', borderRadius: 12, border: '1px solid #edecea', padding: 18, marginBottom: 12 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <I n="book" s={16} c="#C2185B" />
            Brand Profile
          </h3>
          <button
            // Live-reported (Gloria, staging), twice now: this used to push to
            // /social-media/brand-setup/ (the first-run onboarding wizard,
            // which redirects straight back to /workspace/ once onboarding
            // is done — always true here), then to a ?edit=1 bypass on that
            // same page. Both were the wrong destination: "edit your brand"
            // means Brand Playbook (voice, content pillars, formats,
            // guardrails, audience — the actual onboarding-wizard fields,
            // all with their own inline editing there already), not this
            // card's few identity fields. Matches the "Open Brand Playbook"
            // button just below.
            onClick={() => onNavChange('playbook')}
            style={{
              padding: '6px 12px',
              borderRadius: 7,
              border: '1px solid #e5e3df',
              background: '#fff',
              cursor: 'pointer',
              fontFamily: 'var(--wf)',
              fontSize: 12,
              fontWeight: 600,
              color: '#C2185B',
            }}
          >
            Edit Profile
          </button>
        </div>
        <div>
          <div style={{ fontSize: 11, color: '#999', marginBottom: 4, fontWeight: 600 }}>BRAND NAME</div>
          <div style={{ fontSize: 13.5, color: '#333', fontWeight: 500 }}>{brandName || 'Not set'}</div>
        </div>
      </div>

      {/* Brand Playbook — moved here from the Content Studio sidebar: it sets
          voice, visual style and content guidelines for the AI once, not a
          content-creation task you'd reach for while writing a post. */}
      <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #edecea', padding: 18, marginBottom: 12 }}>
        <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
          <I n="book" s={16} c="#C2185B" />
          Brand Playbook
        </h3>
        <p style={{ fontSize: 12, color: '#999', margin: '0 0 14px' }}>
          Set your brand voice, visual style, and content guidelines for the AI.
        </p>
        <button
          onClick={() => onNavChange('playbook')}
          style={{
            width: '100%',
            padding: '12px 14px',
            borderRadius: 9,
            border: '1px solid #e5e3df',
            background: '#fff',
            cursor: 'pointer',
            fontFamily: 'var(--wf)',
            fontSize: 13,
            fontWeight: 600,
            color: '#333',
            textAlign: 'left',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>Open Brand Playbook</span>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M6 12L10 8L6 4" stroke="#999" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* Hidden on prod. */}
      {!IS_PRODUCTION && (
        <>
          {/* V3 Enhanced Prompts */}
          <div
            style={{ background: '#fff', borderRadius: 12, border: '1px solid #edecea', padding: 18, marginBottom: 12 }}
          >
            <h3
              style={{ fontSize: 14, fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}
            >
              <span style={{ fontSize: 18 }}>✨</span>
              Enhanced Image Prompts (V3)
            </h3>
            <div style={{ fontSize: 12.5, color: '#666', lineHeight: 1.6, marginBottom: 14 }}>
              Enable our new 10-block prompt system for richer, more detailed images with better quality and cultural
              sensitivity.
            </div>
            <V3ToggleButton />
          </div>
        </>
      )}

      {/* Subscription Info */}
      <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #edecea', padding: 18, marginBottom: 12 }}>
        <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <I n="trending" s={16} c="#C2185B" />
          Subscription
        </h3>
        <div>
          <div style={{ fontSize: 11, color: '#999', marginBottom: 4, fontWeight: 600 }}>CURRENT PLAN</div>
          <div style={{ fontSize: 13.5, color: '#333', fontWeight: 600, textTransform: 'capitalize' }}>
            {userDetails?.subscriptionTier || 'Free'}
          </div>
        </div>
      </div>

      {/* Agency */}
      <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #edecea', padding: 18, marginBottom: 12 }}>
        <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
          <I n="grid" s={16} c="#C2185B" />
          Agency
        </h3>
        <p style={{ fontSize: 12, color: '#999', margin: '0 0 14px' }}>
          Manage multiple brands, your team, shared credit pool, and reporting.
        </p>
        <button
          onClick={() => onNavChange('agency')}
          style={{
            width: '100%',
            padding: '12px 14px',
            borderRadius: 9,
            border: '1px solid #e5e3df',
            background: '#fff',
            cursor: 'pointer',
            fontFamily: 'var(--wf)',
            fontSize: 13,
            fontWeight: 600,
            color: '#333',
            textAlign: 'left',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>Open Agency Dashboard</span>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M6 12L10 8L6 4" stroke="#999" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      {/* Quick Actions */}
      <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #edecea', padding: 18 }}>
        <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <I n="trending" s={16} c="#C2185B" />
          Quick Actions
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            onClick={() => onNavChange('billing')}
            style={{
              width: '100%',
              padding: '12px 14px',
              borderRadius: 9,
              border: '1px solid #e5e3df',
              background: '#fff',
              cursor: 'pointer',
              fontFamily: 'var(--wf)',
              fontSize: 13,
              fontWeight: 600,
              color: '#333',
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span>View Billing & Credits</span>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M6 12L10 8L6 4" stroke="#999" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
          <button
            onClick={() => {
              onBillingTabChange('plans');
              onNavChange('billing');
            }}
            style={{
              width: '100%',
              padding: '12px 14px',
              borderRadius: 9,
              border: 'none',
              background: 'linear-gradient(135deg, #C2185B, #E91E63)',
              color: '#fff',
              cursor: 'pointer',
              fontFamily: 'var(--wf)',
              fontSize: 13,
              fontWeight: 700,
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span>Upgrade Plan</span>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M6 12L10 8L6 4" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>
    </SubPage>
  );
};

/* ── Feed types ─────────────────────────────────────────────────────────── */
interface FeedMsg {
  id: string;
  type: 'jane' | 'user';
  time: string;
  content: ReactNode;
}

function detectNavigateFromReply(reply: string): string | null {
  // Normalize curly/typographic quotes to plain ASCII (using Unicode escapes to avoid source encoding issues)
  const r = reply
    .toLowerCase()
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');

  // Section-name phrases — if the reply mentions a section in any navigational context
  const sectionPhrases: [string[], string][] = [
    [['billing section', 'billing tab', 'in the billing', 'to the billing', 'view billing', 'your billing'], 'billing'],
    [
      [
        'connected accounts section',
        'connected accounts tab',
        'in the connected accounts',
        'to the connected accounts',
        'connected accounts page',
        'connect your instagram',
        'connect your facebook',
        'connect your linkedin',
      ],
      'connections',
    ],
    [
      [
        'posting schedule',
        'in the schedule',
        'to the schedule',
        'needs review',
        'your drafts',
        'in drafts',
        'create content',
        'content creator',
        'head to create',
        'in create content',
        'to create content',
      ],
      'schedule',
    ],
    [
      ['performance section', 'performance tab', 'in the performance', 'to the performance', 'performance page'],
      'performance',
    ],
    [['brand playbook', 'in the playbook', 'to the playbook'], 'playbook'],
    [['market intel', 'in the intel', 'to the intel'], 'intel'],
    [['blog generator', 'blog section', 'in the blog', 'to the blog'], 'blog'],
    [['settings section', 'settings tab', 'in the settings', 'to the settings', 'settings page'], 'settings'],
    [['notifications section', 'notifications tab', 'in the notifications'], 'notifications'],
  ];

  for (const [phrases, key] of sectionPhrases) {
    if (phrases.some((p) => r.includes(p))) return key;
  }

  // Fallback: generic navigation phrases + section keyword
  const isNavigating =
    r.includes('take you to') ||
    r.includes('taking you to') ||
    r.includes('navigate to') ||
    r.includes('go to the') ||
    r.includes('head to') ||
    r.includes('visit the') ||
    r.includes('sending you to') ||
    r.includes('opening the') ||
    r.includes('redirecting you') ||
    r.includes("let's go") ||
    r.includes('can find it in') ||
    r.includes('you can go') ||
    r.includes('i will take you') ||
    r.includes('let me take you');
  if (!isNavigating) return null;
  if (r.includes('billing')) return 'billing';
  if (r.includes('connected account') || r.includes('connection')) return 'connections';
  if (r.includes('schedule') || r.includes('draft')) return 'schedule';
  if (r.includes('performance') || r.includes('analytic')) return 'performance';
  if (r.includes('playbook')) return 'playbook';
  if (r.includes('intel')) return 'intel';
  if (r.includes('blog')) return 'blog';
  if (r.includes('settings')) return 'settings';
  if (r.includes('notification')) return 'notifications';
  return null;
}

const STATUS_MSGS = [
  'Monitoring trends in your niche...',
  'Analysing audience engagement patterns...',
  'Optimising your posting schedule...',
  'Scanning for trending hashtags...',
  'Generating content ideas...',
];

const NAV = [
  {
    id: 'workspace',
    icon: 'home',
    label: 'Workspace',
    tooltip: "Your AI command centre — chat with URI Agent and see today's briefing",
  },
  {
    id: 'messages',
    icon: 'inbox',
    label: 'Customer Messages',
    tooltip: 'Reply to DMs and comments across Instagram, Facebook, WhatsApp and TikTok — all in one inbox',
  },
  {
    id: 'schedule',
    icon: 'calendar',
    label: 'Create Content',
    tooltip: 'Generate, review, and schedule social media posts across all your platforms',
  },
  {
    id: 'connections',
    icon: 'share',
    label: 'Connected Accounts',
    tooltip: 'Link your Facebook, Instagram, LinkedIn, and X accounts to publish directly',
  },
  {
    id: 'performance',
    icon: 'chart',
    label: 'Performance',
    tooltip: 'Posts, accounts, and market intel — all your insights in one place',
  },
  {
    id: 'market-intelligence',
    icon: 'eye',
    label: 'Market Intelligence',
    tooltip: "What customers want, what stops them buying, and what's changing in your market — with evidence",
  },
  {
    id: 'campaigns',
    icon: 'megaphone',
    label: 'Campaigns',
    tooltip: 'Tell Jane what to promote — she plans, designs, and runs it for you',
  },
  {
    id: 'blog',
    icon: 'book',
    label: 'Blog',
    tooltip: 'Generate SEO-optimized blog posts and manage your drafts',
  },
  {
    id: 'playbook',
    icon: 'book',
    label: 'Brand Playbook',
    tooltip: 'Set your brand voice, visual style, and content guidelines for the AI',
  },
  {
    id: 'settings',
    icon: 'settings',
    label: 'Settings',
    tooltip: 'Manage your profile, preferences, and account integrations',
  },
  {
    id: 'billing',
    icon: 'trending',
    label: 'Billing',
    tooltip: 'View your plan, content credits, and billing history',
  },
  {
    // ADMIN ONLY — filtered out below unless /jane-ads/admin/access allows it. Shows
    // other businesses' reasoning and performance, so it is never client-facing
    // (CI-SPEC-01 §4.5). Hiding the item is convenience; every endpoint re-checks.
    id: 'records',
    icon: 'book',
    label: 'Records',
    tooltip: 'What Jane decided on each campaign, and what the buckets say',
    adminOnly: true,
  },
  {
    id: 'visual-engine-v2',
    icon: 'grid',
    label: '🧪 Visual Engine V2',
    tooltip:
      'Beta: isolated 4-layer compositing engine (content + imagery + brand + template-fill), not yet wired into the main Create Content flow',
  },
  {
    // Global platform admin (user management, credit/trial adjustment,
    // access codes) — a DIFFERENT admin concept from `records` above's
    // Jane-Ads-specific isAdsAdmin, deliberately not reusing that flag so
    // the two permission systems stay distinct. AdminUsersPage.tsx also
    // re-checks server-side and self-redirects non-admins away; hiding the
    // nav item is convenience, not the real gate.
    id: 'admin',
    icon: 'settings',
    label: 'Admin',
    tooltip: 'User management, credit/trial adjustment, and partner access codes',
    platformAdminOnly: true,
  },
  {
    // Same platform-admin gate as `admin` above — a market and its topics,
    // sources and readings are shared across every subscribed business,
    // not any one tenant's own data, so this lives outside the brand-
    // scoped Market Intelligence page. ListeningCurationPage.tsx also
    // re-checks server-side and self-redirects non-admins away.
    id: 'listening-curation',
    icon: 'eye',
    label: 'Listening Curation',
    tooltip: 'Topics, sources, review queue, golden datasets, replay and product metrics for Listening Intelligence',
    platformAdminOnly: true,
  },
];

// Kept as the 5 tabs it already had (Create/Analytics/Playbook/More
// untouched) — only the first one now matches the desktop default-landing
// change (Home replacing the chat, see PRIMARY_NAV above). A full mobile
// redesign to the approved design's own 5-tab set (Home/Content/
// Campaigns/Messages/Performance) is later work, not done here.
const MOBILE_TABS = [
  { id: 'home', icon: 'home', label: 'Home' },
  { id: 'schedule', icon: 'calendar', label: 'Create' },
  { id: 'campaign-overview', icon: 'megaphone', label: 'Campaigns' },
  { id: 'playbook', icon: 'book', label: 'Playbook' },
  { id: 'more', icon: 'settings', label: 'More' },
];

// Every NAV id that the bottom bar has no room for lives here, so mobile can
// still reach all of them — MOBILE_TABS only holds the five primary destinations.
const MORE_NAV: { id: string; icon: string; label: string; href?: string; target?: string; anchor?: string }[] = [
  // Messaging had no way in on phones except the Home card.
  { id: 'messages', icon: 'inbox', label: 'Messaging' },
  { id: 'performance', icon: 'chart', label: 'Analytics' },
  { id: 'blog', icon: 'book', label: 'Blog' },
  { id: 'market-intelligence', icon: 'eye', label: 'Market Intelligence' },
  // Business Pulse moved inside Brand Playbook — no longer its own destination.
  { id: 'connections', icon: 'share', label: 'Connected Accounts' },
  { id: 'settings', icon: 'settings', label: 'Settings' },
  { id: 'billing', icon: 'trending', label: 'Billing' },
  // Live-reported (Gloria, staging): this used to be its own entry pointing at
  // /settings/social-accounts/ — that route is itself nothing but a redirect
  // shim straight back to ?tab=connections (see that page's own source), i.e.
  // a pure duplicate of "Connected Accounts" above. Removed rather than kept
  // as dead weight; desktop's own Connected Accounts page already exposes
  // "Social Accounts" as a section within that one page, same destination.
  {
    id: 'brand-setup',
    icon: 'edit',
    label: 'Edit Brand Setup',
    // Live-reported (Gloria, staging), twice now: this used to push to the
    // standalone /social-media/brand-setup/ route — the first-run
    // onboarding wizard, whose own init effect immediately
    // router.replace('/workspace/') once onboarding_completed is true, i.e.
    // for every account that can actually reach this nav item. First fix
    // routed this to Settings > Brand Profile instead, which was still
    // wrong — "Brand Setup" means the Brand Playbook (voice, content
    // pillars, formats, guardrails, audience, the actual onboarding-wizard
    // fields), not the few identity fields Settings' own Brand Profile
    // card shows. Brand Playbook already has full inline editing for every
    // one of those fields, so this goes straight there now.
    target: 'playbook',
  },
  { id: 'visual-engine-v2', icon: 'grid', label: '🧪 Visual Engine V2' },
];

// Product-restructure redesign (URI Social — Product Restructure & Ads
// Workspace Requirements): the primary sidebar collapses to these 6
// destinations + Settings, matching the approved design. NAV/MORE_NAV above
// are left untouched — every tab they point to (Market Intelligence, Blog,
// Brand Playbook, Billing, Records, Visual Engine V2, admin pages, and the
// original chat-based "workspace" home) still exists and is still reachable
// by its same id/URL; they just don't have a primary sidebar button yet.
// Where each of those belongs (nested under Content Studio? Performance?
// Settings?) is a later phase of this same redesign, not decided here.
const PRIMARY_NAV = [
  {
    id: 'home',
    icon: 'home',
    label: 'Home',
    tooltip: "Dashboard, key shortcuts and a quick look at today's activity",
  },
  {
    id: 'schedule',
    icon: 'calendar',
    label: 'Content Studio',
    tooltip: 'Generate, review, and schedule social media posts across all your platforms',
  },
  {
    id: 'campaigns',
    icon: 'megaphone',
    label: 'Campaign Manager',
    tooltip: 'Tell Jane what to promote — she plans, designs, and runs it for you',
  },
  {
    id: 'messages',
    icon: 'inbox',
    // Was "Automated Messaging" — live-reported: that text alone needs more
    // width than this row has at 13px bold, so it wrapped to two lines and
    // threw off the row's height next to every other section's one-liner.
    // The tooltip already says what it does in full.
    label: 'Messaging',
    tooltip: 'Reply to DMs and comments across Instagram, Facebook, WhatsApp and TikTok — all in one inbox',
  },
  {
    id: 'performance',
    icon: 'chart',
    label: 'Performance',
    tooltip: 'Posts, accounts, and market intel — all your insights in one place',
  },
  {
    id: 'connections',
    icon: 'share',
    label: 'Connected Accounts',
    tooltip: 'Link your Facebook, Instagram, LinkedIn, and X accounts to publish directly',
  },
];

// Pages hidden on prod only (dev keeps them all): Customer Messages / Onebox,
// Market Intelligence (+ the Performance page's intel view), and Blog.
// Messaging (Onebox) is live on prod since 2026-11-27; the rest stay hidden there.
const PROD_HIDDEN_NAV = new Set(['market-intelligence', 'intel', 'blog', 'visual-engine-v2']);
const isHiddenOnProd = (id: string) => IS_PRODUCTION && PROD_HIDDEN_NAV.has(id);
const VISIBLE_PRIMARY_NAV = PRIMARY_NAV.filter((n) => !isHiddenOnProd(n.id));

const LOWER_NAV = [
  {
    id: 'settings',
    icon: 'settings',
    label: 'Settings',
    tooltip: 'Manage your profile, preferences, and account integrations',
  },
  {
    id: 'help',
    icon: 'help',
    label: 'Help & Support',
    tooltip: 'Get help or contact support',
  },
];


/* ══════════════════════════════════════════════════════════════════════════
   MAIN DASHBOARD
═══════════════════════════════════════════════════════════════════════════ */
/** Scroll to a section of a page and glow it briefly, so a sub-menu jump is visible even when
 *  the section is already on screen (Settings' Account/Security/Brand Profile all fit one view). */
function scrollToAndFlash(el: HTMLElement | null) {
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  el.animate?.(
    [
      { boxShadow: '0 0 0 0 rgba(194,24,91,0)' },
      { boxShadow: '0 0 0 4px rgba(194,24,91,.35)', offset: 0.25 },
      { boxShadow: '0 0 0 0 rgba(194,24,91,0)' },
    ],
    { duration: 1600, easing: 'ease-out' }
  );
}

export default function WorkspaceDashboard() {
  // Same gate the Revenue tab uses (/jane-ads/admin/access). The Records item shows
  // other businesses' reasoning and performance, so it is hidden for everyone else —
  // and every endpoint behind it re-checks server-side regardless (CI-SPEC-01 §4.5).
  const [isAdsAdmin, setIsAdsAdmin] = useState(false);
  // New capabilities rolled out in stages (staff first, then a share of brands).
  const { flags: featureFlags } = useFeatures();

  useEffect(() => {
    CampaignService.billingAccess()
      .then(setIsAdsAdmin)
      .catch(() => setIsAdsAdmin(false));
  }, []);

  const { logoutUser, userDetails, isAdminUser, isSupportUser } = useAuth();
  const { unreadCount } = useNotifications();
  const { showVerifyModal, setShowVerifyModal, requireEmailVerification } = useEmailVerification();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [ready, setReady] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [nav, setNav] = useState(() => searchParams?.get('tab') || 'home');
  const [billingTab, setBillingTab] = useState<'overview' | 'credits' | 'payments' | 'plans'>('overview');
  const [sIdx, setSIdx] = useState(0);
  const [feed, setFeed] = useState<FeedMsg[]>([]);
  const [chatHistory, setChatHistory] = useState<{ role: string; content: string }[]>([]);
  const [historyMessages, setHistoryMessages] = useState<
    { role: string; content: string; created_at: string }[] | null
  >(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const streamAbortRef = useRef<{ abort: () => void } | null>(null);
  const [attachment, setAttachment] = useState<{
    previewUrl: string;
    uploadedUrl: string | null;
    uploading: boolean;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Revoke blob URL when attachment changes or unmounts to prevent stale-blob errors
  useEffect(() => {
    return () => {
      if (attachment?.previewUrl) URL.revokeObjectURL(attachment.previewUrl);
    };
  }, [attachment?.previewUrl]);
  const [profile, setProfile] = useState<BrandProfileData | null>(null);
  const isMobile = useIsMobile();
  const [switcherBrands, setSwitcherBrands] = useState<BrandAccount[] | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  // Mobile has no sidebar to show a section's subNav inline (Content Studio,
  // Campaign Manager, Performance, Settings, Connected Accounts each have
  // one) — this drawer is that, reusing the exact same subNav arrays the
  // sidebar renders rather than a second, divergent mobile-only list.
  const [sectionNavOpen, setSectionNavOpen] = useState(false);
  // Product-restructure redesign: top-bar quick search. Real, if basic —
  // jumps between the primary destinations rather than being decorative.
  // Full content/campaign/message search (per the approved design's
  // placeholder copy) isn't built yet; this is the honest first version.
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
        searchInputRef.current?.focus();
      }
      if (e.key === 'Escape') setSearchOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const [trialExpiredOpen, setTrialExpiredOpen] = useState(false);
  const [planPromptReason, setPlanPromptReason] = useState<'credits_out' | 'no_plan' | null>(null);
  const [trialEndingDismissed, setTrialEndingDismissed] = useState(false);
  const [janeMessage, setJaneMessage] = useState<JaneFirstMessageResponse | null>(null);
  const [janeGenerating, setJaneGenerating] = useState(false);
  const feedEnd = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // Meta returns here to finish connecting an account. During brand setup that happens in a
    // small sign-in window opened by the setup page, so it must be allowed to finish here
    // instead of being sent back to setup halfway through.
    const finishingConnection = !!searchParams?.get('connected');
    BrandProfileService.isOnboardingDone().then((done) => {
      // Only redirect on a confirmed "not done" — null means the check
      // failed (expired token, network error, etc.), and the global 401
      // handler already logs the user out to /login in the auth case, so
      // this must not race it with a wrong redirect to brand-setup.
      if (done === false && !finishingConnection) router.replace('/social-media/brand-setup/');
    });
    BrandProfileService.get().then((res) => {
      if (res.status && res.responseData) setProfile(res.responseData);
    });
  }, [router]);

  useEffect(() => {
    AgencyService.listBrands()
      .then((res) => setSwitcherBrands(res.status ? (res.responseData ?? []) : []))
      .catch(() => setSwitcherBrands([]));
  }, []);

  // Keep nav in sync with the ?tab= URL param so that router.push('/workspace/?tab=connections')
  // from child components (DraftCard, Schedule All dialog) actually switches the visible section.
  useEffect(() => {
    const tab = searchParams?.get('tab');
    if (tab) setNav(tab);
  }, [searchParams]);

  useEffect(() => {
    // Live-reported bug: the tour's full-page click-catcher backdrop (see
    // GuidedTour, "Clickable backdrop... to allow skip on outside click")
    // swallows the FIRST real click anywhere on the page while it's open,
    // dismissing the tour silently instead of reaching whatever the user
    // actually meant to click — e.g. a plan-variant card's "Select this
    // one", making "Build this ad" look broken/stuck disabled until a
    // second click. A direct link to a specific tab (?tab=campaigns, etc.)
    // means the user is returning to do real work, not landing fresh — the
    // tour should never auto-launch on top of that.
    if (!localStorage.getItem('uri_tour_v1') && !searchParams?.get('tab')) {
      const t = setTimeout(() => setTourOpen(true), 900);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep URL in sync with nav so that router.push('/workspace/?tab=X') always triggers a URL change.
  // Overview -> open one running campaign on the Campaigns page (scrolled to + highlighted).
  const [focusCampaignId, setFocusCampaignId] = useState<string | null>(null);
  const clearFocusCampaign = useCallback(() => setFocusCampaignId(null), []);

  const goTo = useCallback(
    (id: string) => {
      setNav(id);
      router.replace(`/workspace/?tab=${id}`, { scroll: false } as Parameters<typeof router.replace>[1]);
    },
    [router]
  );

  // Product-restructure redesign: Content Studio's contextual sidebar
  // (SECTION_NAV.schedule below) needs to land on one of ContentManagerPage's
  // own internal tabs (Create/Content Library/Calendar/Saved/AI Tools), not
  // just open the page on whatever it last showed. `seq` bumps on every
  // click so re-selecting the SAME sub-item while already on this page
  // still re-applies it (a plain tab value wouldn't change and the effect
  // wouldn't re-fire).
  const [contentStudioNav, setContentStudioNav] = useState<{ tab: ContentTab; seq: number }>({
    tab: 'create',
    seq: 0,
  });

  // Mobile sub-menu tab row: bring the current page's tab into view when the page changes.
  useEffect(() => {
    if (!isMobile) return;
    const id = window.requestAnimationFrame(() => {
      document.querySelector('[data-subnav-active="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(id);
  }, [nav, isMobile, contentStudioNav]);
  const goToContentStudioTab = useCallback(
    (tab: ContentTab) => {
      setContentStudioNav((prev) => ({ tab, seq: prev.seq + 1 }));
      goTo('schedule');
    },
    [goTo]
  );

  // Product-restructure redesign: a top-level section with a contextual
  // sidebar (matching the approved design's Content Studio / Campaign
  // Manager / Automated Messaging sub-nav panels) swaps the ENTIRE sidebar
  // to its own item list while nav is anywhere inside it — not a second
  // rail alongside the primary one. `real: false` items are honest stubs
  // for confirmed-missing features (no fake page, a plain explanation of
  // what exists instead) rather than either hiding them or faking a page.
  const contentStudioSubNav = [
    {
      id: 'create',
      icon: 'edit',
      label: 'Create Content',
      active: nav === 'schedule' && contentStudioNav.tab === 'create',
      onClick: () => goToContentStudioTab('create'),
    },
    {
      id: 'library',
      icon: 'file',
      label: 'Content Library',
      active: nav === 'schedule' && contentStudioNav.tab === 'library',
      onClick: () => goToContentStudioTab('library'),
    },
    {
      id: 'calendar',
      icon: 'calendar',
      label: 'Calendar',
      active: nav === 'schedule' && contentStudioNav.tab === 'calendar-v2',
      onClick: () => goToContentStudioTab('calendar-v2'),
    },
    // Auto-Generate removed from this nav per staging feedback (item 5) —
    // AutoGenerateTab itself is untouched and still reachable via
    // goToContentStudioTab('auto') if it needs a home again later.
    {
      id: 'video',
      icon: 'video',
      label: '🎬 Video',
      // Same orphan as Auto above — the classic tab-scroll row (Create/
      // Library/Auto/Video) had a real, working Video pill that the
      // restructure dropped along with the row itself. Re-linked here.
      active: nav === 'schedule' && contentStudioNav.tab === 'video',
      onClick: () => goToContentStudioTab('video'),
    },
    {
      id: 'blog',
      icon: 'book',
      label: 'Blog',
      // Not in the approved design's Content Studio list, but Blog has no
      // other stated home anywhere in it either (PRD §10's own open
      // question) — a real, working feature needs SOME place to live.
      active: nav === 'blog',
      onClick: () => goTo('blog'),
    },
    // "AI Tools" (-> Visual Engine V2) used to live here too, but that panel
    // is an explicitly beta, not-wired-into-production testing surface (see
    // its own top-of-file doc comment) — the restructure gave it a
    // prominent all-user button it was never meant to have. It's still
    // reachable exactly as before: mobile's "More" tab (MORE_NAV above).
  ].filter((n) => !isHiddenOnProd(n.id));

  const campaignManagerSubNav = [
    {
      id: 'campaign-overview',
      icon: 'chart',
      // Was an internal tab on the chat page being retired (CampaignsPage.tsx's
      // 'home') — a real sidebar destination now, same as everything else here,
      // and the first thing you see entering Campaign Manager.
      label: 'Overview',
      active: nav === 'campaign-overview',
      onClick: () => goTo('campaign-overview'),
    },
    {
      id: 'campaign-wizard',
      icon: 'edit',
      // Was "New Campaign Builder" — that name only existed to distinguish it
      // from the old chat-driven 'campaigns' page while both were reachable for
      // comparison. That page is now hidden from this menu (still reachable by
      // deep link for the hand-offs that still depend on it — ad-test/video-
      // polish resume), so this is simply "Campaigns" now.
      label: 'Campaigns',
      active: nav === 'campaign-wizard',
      onClick: () => goTo('campaign-wizard'),
    },
    {
      id: 'campaign-growth',
      icon: 'eye',
      label: 'Growth',
      active: nav === 'campaign-growth',
      onClick: () => goTo('campaign-growth'),
    },
    {
      id: 'campaign-wallet',
      icon: 'trending',
      // Not the same balance as "Budget & Billing" below — this is what Jane
      // spends on Meta/TikTok/Google, Budget & Billing is the app subscription.
      label: 'Ad Wallet',
      active: nav === 'campaign-wallet',
      onClick: () => goTo('campaign-wallet'),
    },
    ...(isAdsAdmin
      ? [
          {
            id: 'campaign-revenue',
            icon: 'settings',
            label: 'Revenue',
            active: nav === 'campaign-revenue',
            onClick: () => goTo('campaign-revenue'),
          },
        ]
      : []),
    // "Ad Accounts" used to live here too, as a link that silently jumped out
    // to Connected Accounts' own "Ad Accounts" heading — confusing precisely
    // because it looked like a Campaign Manager destination (it even sat in
    // this list) but never actually stayed one; `active` here was hard-coded
    // false because it could never truthfully highlight as "you are here".
    // Connected Accounts already has its own real nav entry for this, so
    // dropped rather than kept as a second, misleading path to the same page.
    //
    // "Audiences" used to live here too — dropped rather than left as a stub.
    // Unlike Creatives below, there's no reusable-audience concept on the
    // backend to give a real page to: Jane computes audience strategy fresh
    // per campaign from context (business, budget, city), not from saved
    // segments, so a "library" here would mean inventing data the AI-driven
    // model doesn't use, just to have something to show.
    {
      id: 'creatives',
      icon: 'image',
      label: 'Creatives',
      active: nav === 'creatives',
      onClick: () => goTo('creatives'),
    },
    // "Performance" used to live here too, for the exact same reason Ad
    // Accounts just got dropped — it jumped to the standalone Performance
    // section (which already has its own proper sidebar entry) rather than
    // opening anything of its own, and could never show as "active" here.
    //
    // "Budget & Billing" used to live here too — a second entry point to the
    // exact same page as Settings' own "Billing & Subscription" below, under
    // a different label. Live-reported: this is app subscription billing, not
    // ad spend (that's Ad Wallet, above, and it stays) — dropped the duplicate
    // rather than keep two sidebar paths to the one page.
  ];

  const performanceSubNav = [
    {
      id: 'overview',
      icon: 'chart',
      label: 'Performance',
      active: nav === 'performance',
      onClick: () => goTo('performance'),
    },
    {
      id: 'market-intelligence',
      icon: 'eye',
      label: 'Market Intelligence',
      active: nav === 'market-intelligence',
      onClick: () => goTo('market-intelligence'),
    },
  ].filter((n) => !isHiddenOnProd(n.id));

  // Account/Security/Brand Profile are sections of the one SettingsPage, not
  // separate pages — same "real destination, scroll straight to it" fix as
  // Campaign Manager's Ad Accounts entry above.
  const goToSettingsAnchor = (anchor: string) => {
    setNav('settings');
    router.replace(`/workspace/?tab=settings&anchor=${anchor}`, {
      scroll: false,
    } as Parameters<typeof router.replace>[1]);
  };

  const settingsSubNav = [
    {
      id: 'settings-account',
      icon: 'settings',
      label: 'Account',
      active: nav === 'settings' && searchParams?.get('anchor') === 'account',
      onClick: () => goToSettingsAnchor('account'),
    },
    {
      id: 'settings-security',
      icon: 'lock',
      label: 'Security',
      active: nav === 'settings' && searchParams?.get('anchor') === 'security',
      onClick: () => goToSettingsAnchor('security'),
    },
    {
      id: 'settings-brand',
      icon: 'edit',
      label: 'Brand Profile',
      active: nav === 'settings' && searchParams?.get('anchor') === 'brand',
      onClick: () => goToSettingsAnchor('brand'),
    },
    {
      id: 'playbook',
      icon: 'book',
      label: 'Brand Playbook',
      active: nav === 'playbook',
      onClick: () => goTo('playbook'),
    },
    {
      id: 'settings-billing',
      icon: 'trending',
      label: 'Billing & Subscription',
      active: nav === 'billing',
      onClick: () => goTo('billing'),
    },
    {
      id: 'agency',
      icon: 'grid',
      label: 'Agency',
      active: nav === 'agency',
      onClick: () => goTo('agency'),
    },
  ];

  // Social Accounts/Ad Accounts are the two real section headings on
  // Connected Accounts' one page (see the connections-section-social/
  // connections-section-ads ids on that page) — same scroll-straight-to-it
  // fix as Settings' Account/Security/Brand Profile above, and the one
  // Campaign Manager's own "Ad Accounts" entry now reuses too.
  const goToConnectionsAnchor = (anchor: string) => {
    setNav('connections');
    router.replace(`/workspace/?tab=connections&anchor=${anchor}`, {
      scroll: false,
    } as Parameters<typeof router.replace>[1]);
  };

  const connectionsSubNav = [
    {
      id: 'connections-social',
      icon: 'share',
      label: 'Social Accounts',
      active: nav === 'connections' && searchParams?.get('anchor') === 'social',
      onClick: () => goToConnectionsAnchor('social'),
    },
    {
      id: 'connections-ads',
      icon: 'megaphone',
      label: 'Ad Accounts',
      active: nav === 'connections' && searchParams?.get('anchor') === 'ads',
      onClick: () => goToConnectionsAnchor('ads'),
    },
  ];

  // Automated Messaging (InboxDashboard) has had these same six sub-views —
  // Inbox, Connections, Insights, Brand Voice, AI Usage, Inbox Settings — as
  // its own in-page left rail for a while, but never got the sidebar
  // dropdown every other section here has, so there was no "jump straight to
  // Brand Voice" from outside the page. InboxDashboard's `view` param
  // already handled `connections` (a Meta OAuth redirect lands back there);
  // reusing the same param for the rest keeps this a one-line change there.
  // Live-reported: none of these ever highlighted — `view` lives in the URL,
  // not in `nav`, and nothing here was reading it back. Tried reading it
  // straight off searchParams (reactive the same way elsewhere in this
  // component for OAuth redirect params) first, but router.replace's actual
  // effect on useSearchParams() lands on its own async schedule — clicking
  // through the submenu could show last click's highlight, or two at once,
  // for anywhere from nothing to over a second. Plain state, set synchronously
  // in the same click as the navigation (same pattern `nav` itself already
  // uses), has no such lag — the URL still carries the view for deep links
  // and the back button; it's just not this state's own source of truth.
  const [messagesViewState, setMessagesViewState] = useState(() => searchParams?.get('view') || 'inbox');
  const goToMessagesView = (view: string) => {
    setNav('messages');
    setMessagesViewState(view);
    router.replace(`/workspace/?tab=messages&view=${view}`, {
      scroll: false,
    } as Parameters<typeof router.replace>[1]);
  };
  const messagesView = nav === 'messages' ? messagesViewState : null;

  // The Messaging sections, in the order the page's own tabs show them, then Settings
  // (the gear on the page). The older names still work: InboxDashboard maps
  // "connections" and "usage" to Settings.
  const messagesSubNav = (
    [
      ['inbox', 'inbox', 'Inbox'],
      ['automations', 'sliders', 'Automations'],
      ['audience', 'users', 'Audience'],
      ['catalog', 'grid', 'Products & Services'],
      ['voice', 'mic', 'Brand Voice'],
      ['insights', 'chart', 'Insights'],
      ['settings', 'settings', 'Settings'],
    ] as const
  ).map(([view, icon, label]) => ({
    id: `messages-${view}`,
    icon,
    label,
    active:
      messagesView === view || (view === 'settings' && (messagesView === 'connections' || messagesView === 'usage')),
    onClick: () => goToMessagesView(view),
  }));

  // Which contextual sidebar (if any) the current nav value belongs to.
  // A nav id not claimed by any zone falls through to the flat PRIMARY_NAV
  // sidebar instead — this is also why reusing a PRIMARY_NAV-owned id in a
  // sub-item (Performance, Connected Accounts) is safe: clicking it is
  // meant to pop back out to the top-level view, not fake a dedicated page.
  const activeSection:
    | 'content-studio'
    | 'campaign-manager'
    | 'messages'
    | 'performance'
    | 'settings'
    | 'connections'
    | null = ['schedule', 'blog', 'visual-engine-v2'].includes(nav)
    ? 'content-studio'
    : [
          'campaigns',
          'campaign-wizard',
          'campaign-overview',
          'campaign-growth',
          'campaign-wallet',
          'campaign-revenue',
        ].includes(nav)
      ? 'campaign-manager'
      : nav === 'messages'
        ? 'messages'
        : ['performance', 'market-intelligence'].includes(nav)
          ? 'performance'
          : // 'playbook' moved here from content-studio's list — it has no item in
            // that sidebar (deliberately moved into Settings, see SettingsPage's own
            // comment on why), so it belongs with 'settings' and 'agency' now that
            // both of those have real Settings sub-nav entries too. 'billing' moved
            // here too once Campaign Manager's own duplicate "Budget & Billing" entry
            // was dropped — Settings' "Billing & Subscription" is the only path to it now.
            ['settings', 'playbook', 'agency', 'billing'].includes(nav)
            ? 'settings'
            : nav === 'connections'
              ? 'connections'
              : null;

  const SECTION_META: Record<string, { label: string; subNav: typeof contentStudioSubNav }> = {
    'content-studio': { label: 'Content Studio', subNav: contentStudioSubNav },
    'campaign-manager': { label: 'Campaign Manager', subNav: campaignManagerSubNav },
    messages: { label: 'Automated Messaging', subNav: messagesSubNav },
    performance: { label: 'Performance', subNav: performanceSubNav },
    settings: { label: 'Settings', subNav: settingsSubNav },
    connections: { label: 'Connected Accounts', subNav: connectionsSubNav },
  };

  // Maps a PRIMARY_NAV item's id to the zone it expands — the sidebar stays
  // a single flat list and the owning row grows its own sub-items beneath
  // it (accordion), rather than swapping the whole list out for a
  // section-only view.
  const ZONE_BY_PRIMARY_ID: Record<
    string,
    'content-studio' | 'campaign-manager' | 'messages' | 'performance' | 'connections'
  > = {
    schedule: 'content-studio',
    campaigns: 'campaign-manager',
    messages: 'messages',
    performance: 'performance',
    connections: 'connections',
  };
  const [expandedSection, setExpandedSection] = useState<
    'content-studio' | 'campaign-manager' | 'messages' | 'performance' | 'settings' | 'connections' | null
  >(activeSection);
  useEffect(() => {
    if (activeSection) setExpandedSection(activeSection);
  }, [activeSection]);

  // Admin was dropped from the sidebar entirely when the Product Restructure
  // PRD swapped in PRIMARY_NAV/LOWER_NAV (the old flat sidebar's isAdminUser
  // gate on this item never carried over) — the Admin page itself was left
  // fully working, just unreachable from any visible nav. Appending it here,
  // gated the same way the old sidebar gated it, restores the entry point
  // without exposing it to non-admins.
  const lowerNavItems = [
    ...LOWER_NAV,
    ...(isAdminUser
      ? [
          {
            id: 'admin',
            icon: 'settings',
            label: 'Admin',
            tooltip: 'User management, credit/trial adjustment, and partner access codes',
          },
        ]
      : []),
    // Support team (and admins): reply to the questions Jane's WhatsApp reply engine
    // couldn't answer — from aws/prod.
    ...(isSupportUser
      ? [
          {
            id: 'escalations',
            icon: 'inbox',
            label: 'Escalations',
            tooltip: "Reply to customer questions Jane's WhatsApp reply engine couldn't answer",
          },
        ]
      : []),
  ];

  // Quick search needs to reach every REAL destination, not just the 8
  // primary ones — Market Intelligence, Brand Playbook, Blog etc. only
  // have a sidebar button once you're already inside their section, so
  // search is how you get there from anywhere else.
  const searchableDestinations = [
    ...VISIBLE_PRIMARY_NAV,
    ...lowerNavItems,
    ...contentStudioSubNav.map((n) => ({ ...n, tooltip: n.label })),
    ...campaignManagerSubNav
      .filter((n) => n.id !== 'audiences' && n.id !== 'creatives')
      .map((n) => ({ ...n, tooltip: n.label })),
    ...performanceSubNav.map((n) => ({ ...n, tooltip: n.label })),
  ]
    .filter((n) => !isHiddenOnProd(n.id))
    .filter((n, i, arr) => arr.findIndex((o) => o.id === n.id) === i);

  // Jane Ads video-quality hand-off: a video uploaded in a campaign thread can be
  // sent here for polishing, then the finished clip comes back to that exact
  // thread. Lives at this level because it bridges two independent top-level
  // pages (campaigns <-> schedule/Video Polish), neither of which otherwise
  // knows about the other. CampaignsPage unmounts for the trip and remounts on
  // return — pendingVariants (an already-chosen but not-yet-built audience plan)
  // carries through here because it lives in a CampaignsPage-local ref that the
  // remount would otherwise wipe, silently dropping the client's choice and making
  // the resumed build fall back to generating a fresh set of plans instead of
  // using the video for the ad they'd already started building.
  const [videoPolishHandoff, setVideoPolishHandoff] = useState<VideoPolishHandoff | null>(null);
  const [pendingResumeVideo, setPendingResumeVideo] = useState<{
    threadId: string;
    url: string;
    pendingVariants?: PendingVariants;
  } | null>(null);
  const [pendingResumeAdTest, setPendingResumeAdTest] = useState<{ threadId: string; seedMessage: string } | null>(
    null
  );
  // "Use in Campaign Builder" from the Creatives library — same hand-off shape as
  // pendingResumeVideo/pendingResumeAdTest above, bridging two independent
  // top-level pages via a bit of state set right before navigating, consumed once
  // by the destination.
  const [pendingWizardDraft, setPendingWizardDraft] = useState<DraftSummary | null>(null);
  const handleUseDraftInWizard = useCallback(
    (draft: DraftSummary) => {
      setPendingWizardDraft(draft);
      goTo('campaign-wizard');
    },
    [goTo]
  );

  // "Resume" on a draft from the Overview page — same hand-off shape as
  // pendingWizardDraft above. Without this, Overview's Resume button could only
  // land on the Campaign Builder's list (it has no way to open CampaignBuilderPage's
  // own internal "wizard" mode directly), making the user click Resume a second
  // time once they got there — live-reported as confusing double-navigation.
  const [pendingWizardResumeDraft, setPendingWizardResumeDraft] = useState<WizardDraft | null>(null);
  const handleResumeDraftFromOverview = useCallback(
    (draft: WizardDraft) => {
      setPendingWizardResumeDraft(draft);
      goTo('campaign-wizard');
    },
    [goTo]
  );

  // A Listening opportunity card recommended as an ad test lands here with a
  // real draft thread already created server-side (POST /listening/cards/
  // {id}/create already opened it and built the seed message) — this just
  // carries that hand-off into Campaigns and resumes straight into it, same
  // "bridges two independent top-level pages" reasoning as the video-polish
  // hand-off just above. Destructive take here (unlike video's two-step
  // peek/take): there's no separate component downstream to do the real
  // read — CampaignsPage is both the landing tab and the consumer.
  useEffect(() => {
    const seed = takeAdTestSeed();
    if (seed) {
      goTo('campaigns');
      setPendingResumeAdTest({ threadId: seed.threadId, seedMessage: seed.seedMessage });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRequestVideoPolish = useCallback(
    (file: File, threadId: string, pendingVariants?: PendingVariants) => {
      setVideoPolishHandoff({ file, returnThreadId: threadId, pendingVariants });
      goTo('schedule');
    },
    [goTo]
  );

  const handleReturnToCampaignFromPolish = useCallback(
    (url: string) => {
      if (videoPolishHandoff)
        setPendingResumeVideo({
          threadId: videoPolishHandoff.returnThreadId,
          url,
          pendingVariants: videoPolishHandoff.pendingVariants,
        });
      setVideoPolishHandoff(null);
      goTo('campaigns');
    },
    [videoPolishHandoff, goTo]
  );
  // Customer Messages is hidden on prod — removing it from the sidebar list
  // alone didn't stop NotificationBell (and any future ?tab=messages link)
  // from landing here directly, bypassing the sidebar entirely. This closes
  // that off at the route level instead of chasing every entry point.
  useEffect(() => {
    if (isHiddenOnProd(nav)) goTo('workspace');
  }, [nav, goTo]);

  const closeTour = useCallback(
    (navigate = false) => {
      setTourOpen(false);
      localStorage.setItem('uri_tour_v1', '1');
      if (navigate) goTo('schedule');
    },
    [goTo]
  );

  // Plan popup, shown ONCE per situation — not on every visit:
  //  • credits_out — they've had a plan or bought credits and used them all
  //    (never called a "trial"); shown again only after they top up and run
  //    out again.
  //  • no_plan — never paid and the free trial is over.
  // Waits for the balance (hasHadPlan) so it can't guess before it knows, and
  // closes by itself if a plan loads after the trial status.
  const planPromptKey = (reason: string) => `uri_plan_prompt:${userDetails?.userId ?? ''}:${reason}`;
  useEffect(() => {
    if (!userDetails || userDetails.hasHadPlan === undefined) return;
    const credits = userDetails.creditsRemaining ?? 0;
    let reason: 'credits_out' | 'no_plan' | null = null;
    if (!hasActiveSubscription(userDetails.subscriptionTier)) {
      if (userDetails.hasHadPlan) reason = credits <= 0 ? 'credits_out' : null;
      else if (userDetails.trialExpired && credits <= 0) reason = 'no_plan';
    }
    try {
      // Credits back above zero: the next time they run out deserves one reminder.
      if (credits > 0) localStorage.removeItem(planPromptKey('credits_out'));
      if (reason && localStorage.getItem(planPromptKey(reason))) reason = null;
    } catch {
      // storage unavailable: fall back to showing it once for this page load
    }
    setPlanPromptReason(reason);
    setTrialExpiredOpen(!!reason);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    userDetails?.userId,
    userDetails?.hasHadPlan,
    userDetails?.trialExpired,
    userDetails?.subscriptionTier,
    userDetails?.creditsRemaining,
  ]);

  // PRD: Jane's First Message - fetch on workspace load if eligible
  useEffect(() => {
    const fetchJaneMessage = async () => {
      const shouldShow = await JaneService.shouldShowFirstMessage();
      if (shouldShow) {
        const message = await JaneService.getFirstMessage();
        if (message) {
          setJaneMessage(message);
        }
      }
    };
    fetchJaneMessage();
  }, []);

  // PRD Section 8: After the Yes - What Happens Next
  const handleAcceptJaneMessage = async () => {
    if (!janeMessage) return;

    setJaneGenerating(true);
    try {
      const accepted = await JaneService.acceptFirstMessage(janeMessage.message_id);
      if (accepted) {
        await SocialMediaAgentService.generateContent({
          seed_content: accepted.seed_content,
          platforms: accepted.platforms,
          include_images: true,
          post_type: 'feed',
          acknowledged_incomplete_profile: false,
        });

        setJaneMessage(null);
        ToastService.showToast('Jane is creating your content! Check your drafts.', ToastTypeEnum.Success);
      }
    } catch (error) {
      console.error('Error accepting Jane message:', error);
      ToastService.showToast('Failed to generate content. Please try again.', ToastTypeEnum.Error);
    } finally {
      setJaneGenerating(false);
    }
  };

  // PRD Section 9: If They Don't Say Yes - graceful decline
  const handleDeclineJaneMessage = async () => {
    if (!janeMessage) return;
    await JaneService.declineFirstMessage(janeMessage.message_id);
    setJaneMessage(null);
  };

  // Load persisted conversation history on mount
  useEffect(() => {
    SocialMediaAgentService.getAgentChatHistory()
      .then((res) => {
        if (res.status && Array.isArray(res.responseData)) {
          setHistoryMessages(res.responseData);
        } else {
          setHistoryMessages([]);
        }
      })
      .catch(() => setHistoryMessages([]));
  }, []);

  // Show greeting or restore history once both profile and history are ready
  useEffect(() => {
    if (historyMessages === null) return; // still loading
    if (historyMessages.length > 0) {
      const msgs: FeedMsg[] = historyMessages.map((m, i) => ({
        id: 'hist_' + i,
        type: m.role === 'user' ? 'user' : 'jane',
        time: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        content: m.role === 'user' ? m.content : <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{m.content}</p>,
      }));
      setFeed(msgs);
      setChatHistory(historyMessages.map((m) => ({ role: m.role, content: m.content })));
      setTimeout(() => setReady(true), 120);
      return;
    }
    // No history — show welcome greeting
    const name = profile?.brand_name ?? 'your brand';
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setFeed([
      {
        id: 'w1',
        type: 'jane',
        time: now,
        content: (
          <div>
            <p style={{ margin: 0 }}>
              Good {new Date().getHours() < 12 ? 'morning' : 'afternoon'}! I&apos;m fully briefed on{' '}
              <strong>{name}</strong> and ready to help.
            </p>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13, color: '#555', lineHeight: 1.7 }}>
              <li>Ask me anything about your brand — voice, audience, strategy, or performance</li>
              <li>
                Want to create posts? Head to <strong>Create Content</strong> in the sidebar
              </li>
              <li>
                Connect social accounts in <strong>Connected Accounts</strong> to unlock publishing
              </li>
            </ul>
          </div>
        ),
      },
    ]);
    setTimeout(() => setReady(true), 120);
  }, [historyMessages, profile]);

  useEffect(() => {
    const iv = setInterval(() => setSIdx((i) => (i + 1) % STATUS_MSGS.length), 5000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    feedEnd.current?.scrollIntoView({ behavior: 'smooth' });
  }, [feed, typing, streamingText]);

  const autoGrowTextarea = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  const clearConversation = async () => {
    try {
      await SocialMediaAgentService.clearAgentChat();
    } catch {
      // noop — clear locally anyway
    }
    setChatHistory([]);
    setHistoryMessages([]);
    setClearConfirmOpen(false);
    const name = profile?.brand_name ?? 'your brand';
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setFeed([
      {
        id: 'w' + Date.now(),
        type: 'jane',
        time: now,
        content: (
          <div>
            <p style={{ margin: 0 }}>
              Conversation cleared. Still fully briefed on <strong>{name}</strong> — ask me anything about your brand,
              strategy, or audience.
            </p>
          </div>
        ),
      },
    ]);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!e.target.files) return;
    e.target.value = ''; // reset so same file can be re-selected
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setAttachment({ previewUrl, uploadedUrl: null, uploading: true });
    try {
      const res = await SocialMediaAgentService.uploadChatImage(file);
      if (res.status && res.responseData?.url) {
        setAttachment({ previewUrl, uploadedUrl: res.responseData.url, uploading: false });
      } else {
        setAttachment(null);
        ToastService.showToast('Image upload failed. Please try again.', ToastTypeEnum.Error);
      }
    } catch {
      setAttachment(null);
      ToastService.showToast('Image upload failed. Please try again.', ToastTypeEnum.Error);
    }
  };

  const sendMsg = async () => {
    if ((!input.trim() && !attachment?.uploadedUrl) || streamingText !== null) return;
    const txt = input.trim();
    const imageUrl = attachment?.uploadedUrl ?? undefined;
    const previewUrl = attachment?.previewUrl;
    setInput('');
    setAttachment(null);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    setFeed((f) => [
      ...f,
      {
        id: 'u' + Date.now(),
        type: 'user',
        time: now,
        content:
          imageUrl || previewUrl ? (
            <div>
              <img
                src={imageUrl ?? previewUrl}
                alt="attachment"
                style={{
                  maxWidth: '100%',
                  maxHeight: 200,
                  borderRadius: 8,
                  display: 'block',
                  marginBottom: txt ? 8 : 0,
                }}
              />
              {txt && <span>{txt}</span>}
            </div>
          ) : (
            txt
          ),
      },
    ]);
    setTyping(true);

    const userContent = txt || '(image)';
    const nextHistory = [...chatHistory, { role: 'user', content: userContent }];
    setChatHistory(nextHistory);

    const brandContext = profile
      ? {
          brand_name: profile.brand_name,
          industry: profile.industry,
          business_description: profile.product_description,
          brand_voice: profile.derived_voice ?? profile.voice_sample,
          target_audience: profile.audience_age_range
            ? Array.isArray(profile.audience_age_range)
              ? profile.audience_age_range.join(', ')
              : profile.audience_age_range
            : undefined,
          key_products_services: profile.content_pillars,
          brand_colors: profile.brand_colors,
        }
      : undefined;

    try {
      const res = await SocialMediaAgentService.agentChat(nextHistory, imageUrl, brandContext);
      setTyping(false);

      if (!res.status || !res.responseData) {
        setFeed((f) => [
          ...f,
          {
            id: 'j' + Date.now(),
            type: 'jane',
            time: now,
            content: <p style={{ margin: 0 }}>Something went wrong. Please try again.</p>,
          },
        ]);
        return;
      }

      const { reply, navigate } = res.responseData;
      setChatHistory((h) => [...h, { role: 'assistant', content: reply }]);

      const effectiveNavigate = navigate ?? detectNavigateFromReply(reply);

      const words = reply.split(' ');
      let idx = 0;
      setStreamingText('');
      const iv = setInterval(() => {
        idx += 1;
        const chunk = words.slice(0, idx).join(' ');
        setStreamingText(idx < words.length ? chunk : null);
        if (idx >= words.length) {
          clearInterval(iv);
          setFeed((f) => [
            ...f,
            {
              id: 'j' + Date.now(),
              type: 'jane',
              time: now,
              content: <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{reply}</p>,
            },
          ]);
          if (effectiveNavigate) setTimeout(() => goTo(effectiveNavigate), 2000);
        }
      }, 38);

      streamAbortRef.current = { abort: () => clearInterval(iv) };
    } catch {
      setTyping(false);
      setStreamingText(null);
      setFeed((f) => [
        ...f,
        {
          id: 'j' + Date.now(),
          type: 'jane',
          time: now,
          content: <p style={{ margin: 0 }}>Something went wrong. Please try again.</p>,
        },
      ]);
    }
  };

  const goWorkspace = () => goTo('workspace');
  const brandName = profile?.brand_name ?? 'Your Brand';
  const brandInitials = brandName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const PAGES: Record<string, ReactNode> = {
    home: <HomePage onNavigate={goTo} />,
    help: <HelpSupportPage />,
    messages: (
      <InboxDashboard
        isMobile={isMobile}
        onSectionChange={(section) => {
          setMessagesViewState(section);
          router.replace(`/workspace/?tab=messages&view=${section}`, {
            scroll: false,
          } as Parameters<typeof router.replace>[1]);
        }}
      />
    ),
    schedule: (
      <ContentManagerPage
        onJane={goWorkspace}
        isMobile={isMobile}
        requireEmailVerification={requireEmailVerification}
        janeMessage={janeMessage}
        janeGenerating={janeGenerating}
        onAcceptJaneMessage={handleAcceptJaneMessage}
        onDeclineJaneMessage={handleDeclineJaneMessage}
        videoPolishHandoff={videoPolishHandoff}
        onReturnToCampaignFromPolish={handleReturnToCampaignFromPolish}
        initialTab={contentStudioNav}
        onOpenSectionNav={() => setSectionNavOpen(true)}
      />
    ),
    connections: (
      <ConnectionsPage onJane={goWorkspace} isMobile={isMobile} onOpenSectionNav={() => setSectionNavOpen(true)} />
    ),
    records: <RecordsPanel />,
    performance: (
      <PerformancePage onJane={goWorkspace} isMobile={isMobile} onOpenSectionNav={() => setSectionNavOpen(true)} />
    ),
    campaigns: (
      <CampaignsPage
        onJane={goWorkspace}
        onNavigate={goTo}
        onRequestVideoPolish={handleRequestVideoPolish}
        pendingResumeVideo={pendingResumeVideo}
        onResumeVideoConsumed={() => setPendingResumeVideo(null)}
        pendingResumeAdTest={pendingResumeAdTest}
        onResumeAdTestConsumed={() => setPendingResumeAdTest(null)}
      />
    ),
    'campaign-wizard': (
      <CampaignBuilderPage
        pendingDraft={pendingWizardDraft}
        onDraftConsumed={() => setPendingWizardDraft(null)}
        pendingResumeDraft={pendingWizardResumeDraft}
        onResumeDraftConsumed={() => setPendingWizardResumeDraft(null)}
        focusCampaignId={focusCampaignId}
        onFocusConsumed={clearFocusCampaign}
      />
    ),
    'campaign-overview': (
      <CampaignOverviewPage
        onNavigate={goTo}
        onResumeDraft={handleResumeDraftFromOverview}
        onOpenCampaign={(id) => {
          setFocusCampaignId(id);
          goTo('campaign-wizard');
        }}
      />
    ),
    'campaign-growth': <CampaignGrowthPage />,
    'campaign-wallet': <CampaignWalletPage />,
    'campaign-revenue': <CampaignRevenuePage />,
    creatives: <CreativesLibraryPage onUseInWizard={handleUseDraftInWizard} />,
    'market-intelligence': <MarketIntelligencePage />,
    admin: <AdminUsersPage onBack={goWorkspace} />,
    'listening-curation': <ListeningCurationPage onBack={goWorkspace} />,
    intel: <IntelPage onJane={goWorkspace} isMobile={isMobile} onOpenSectionNav={() => setSectionNavOpen(true)} />,
    agency: <AgencyDashboard />,
    blog: <BlogGeneratorTab />,
    playbook: (
      <PlaybookPage
        onJane={goWorkspace}
        profile={profile}
        onProfileUpdate={setProfile}
        isMobile={isMobile}
        onOpenSectionNav={() => setSectionNavOpen(true)}
      />
    ),
    settings: (
      <SettingsPage
        onJane={goWorkspace}
        brandName={brandName}
        onNavChange={goTo}
        onBillingTabChange={setBillingTab}
        isMobile={isMobile}
        onOpenSectionNav={() => setSectionNavOpen(true)}
      />
    ),
    billing: (
      <BillingPage
        onBack={goWorkspace}
        initialTab={billingTab}
        focusBuyCredits={searchParams?.get('billing') === 'buy-credits'}
      />
    ),
    escalations: <EscalationsPage onBack={goWorkspace} />,
    notifications: <NotificationsPanel />,
    'visual-engine-v2': <VisualEngineV2Panel />,
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Urbanist:wght@400;500;600;700;800;900&display=swap');
        :root{--wf:'Urbanist',sans-serif}
        .workspace-root *{box-sizing:border-box}
        .workspace-root{font-family:var(--wf)}
        .workspace-root>*:not(.MuiBox-root):not([class*="Mui"]){margin:0;padding:0}
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
        .workspace-root ::-webkit-scrollbar{width:5px;height:5px}
        .workspace-root ::-webkit-scrollbar-thumb{background:#ddd;border-radius:99px}
        .workspace-root .tab-scroll::-webkit-scrollbar{display:none}
        .workspace-root input:focus,.workspace-root textarea:focus,.workspace-root select:focus{outline:none}
        @keyframes wTypeBounce{0%,80%,100%{transform:translateY(0);opacity:.4}40%{transform:translateY(-5px);opacity:1}}
        @keyframes wStatusFade{0%{opacity:0;transform:translateY(3px)}12%{opacity:1;transform:translateY(0)}88%{opacity:1}100%{opacity:0;transform:translateY(-3px)}}
        .ws-nav-scroll{scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.12) transparent}
        .ws-nav-scroll::-webkit-scrollbar{width:4px}
        .ws-nav-scroll::-webkit-scrollbar-thumb{background:rgba(255,255,255,.12);border-radius:4px}
        .workspace-root{--ws-h:100vh}
        @supports (height: 100dvh){.workspace-root{--ws-h:100dvh}}
        @keyframes tourFadeIn{from{opacity:0}to{opacity:1}}
        @keyframes tourRingPulse{0%,100%{box-shadow:0 0 0 3px #C2185B,0 0 0 7px rgba(194,24,91,.2),0 0 28px rgba(194,24,91,.45)}50%{box-shadow:0 0 0 3px #C2185B,0 0 0 12px rgba(194,24,91,.1),0 0 40px rgba(194,24,91,.25)}}
      `}</style>

      <div
        className="workspace-root"
        style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          // The visible screen height (see .workspace-root below): on phones 100vh is
          // taller or shorter than what the browser actually shows, so the bottom bar
          // floated above a blank strip.
          height: 'var(--ws-h)',
          overflow: 'hidden',
          fontFamily: 'var(--wf)',
          background: '#f5f4f0',
          opacity: ready ? 1 : 0,
          transition: 'opacity .3s',
        }}
      >
        {/* SIDEBAR — desktop only */}
        {!isMobile && (
          <div
            style={{
              width: 224,
              background: '#1a0a12',
              display: 'flex',
              flexDirection: 'column',
              padding: '18px 0',
              flexShrink: 0,
              height: '100%',
              minHeight: 0,
            }}
          >
            <Link
              href="/"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                padding: '0 18px',
                marginBottom: 26,
                textDecoration: 'none',
                cursor: 'pointer',
                transition: 'opacity 0.2s',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = '0.8')}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = '1')}
            >
              <img
                src="/images/urilogo-nobg.png"
                alt="URI Social"
                style={{ width: 32, height: 32, objectFit: 'contain' }}
              />
              <span
                style={{
                  color: '#fff',
                  fontWeight: 300,
                  fontSize: 15,
                  fontFamily: 'Georgia, "Times New Roman", serif',
                  fontStyle: 'italic',
                  letterSpacing: '0.5px',
                }}
              >
                social
              </span>
            </Link>
            {/* On a short screen the menu scrolls here instead of pushing the sidebar
                past the bottom of the window (which left a white strip under the app). */}
            <div
              className="ws-nav-scroll"
              style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {VISIBLE_PRIMARY_NAV.map((n) => {
                  const zone = ZONE_BY_PRIMARY_ID[n.id];
                  const isExpanded = zone != null && expandedSection === zone;
                  const parentActive = zone ? activeSection === zone : nav === n.id;
                  return (
                    <div key={n.id}>
                      <BrandTooltip title={n.tooltip} placement="right" arrow>
                        <button
                          id={`tnav-${n.id}`}
                          onClick={() => {
                            // Toggle: clicking an already-open section collapses it
                            // instead of being a no-op that only another tab's click
                            // could undo.
                            if (zone) setExpandedSection((prev) => (prev === zone ? null : zone));
                            // Campaign Manager's own id is still 'campaigns' (the
                            // hidden chat page) purely so ZONE_BY_PRIMARY_ID/
                            // activeSection keep recognizing this row — clicking the
                            // row itself now lands on Overview, not that page.
                            goTo(n.id === 'campaigns' ? 'campaign-overview' : n.id);
                            // goTo drops the `view` query param entirely (lands on
                            // plain ?tab=messages) — reset the submenu's own state to
                            // match, same as the page itself defaulting to Inbox with
                            // no view param, so the sidebar highlight doesn't keep
                            // showing whatever sub-view was open last time.
                            if (n.id === 'messages') setMessagesViewState('inbox');
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            width: 'calc(100% - 20px)',
                            margin: '0 10px',
                            padding: '9px 12px',
                            borderRadius: 9,
                            background: parentActive ? '#C2185B' : 'transparent',
                            border: 'none',
                            fontFamily: 'var(--wf)',
                            fontSize: 13,
                            color: parentActive ? '#fff' : 'rgba(255,255,255,.55)',
                            fontWeight: parentActive ? 700 : 500,
                            cursor: 'pointer',
                            textAlign: 'left',
                            transition: 'all .12s',
                          }}
                        >
                          <I n={n.icon} s={15} c={parentActive ? '#fff' : 'rgba(255,255,255,.4)'} />
                          <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {n.label}
                          </span>
                          {zone && (
                            <span
                              style={{
                                display: 'inline-flex',
                                transition: 'transform .15s',
                                transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                              }}
                            >
                              <I n="chevronRight" s={12} c={parentActive ? '#fff' : 'rgba(255,255,255,.35)'} />
                            </span>
                          )}
                        </button>
                      </BrandTooltip>
                      {zone && (
                        <div
                          style={{
                            maxHeight: isExpanded ? 320 : 0,
                            overflow: 'hidden',
                            transition: 'max-height .25s ease',
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '3px 0 5px' }}>
                            {SECTION_META[zone].subNav.map((sn) => {
                              const childActive = sn.active;
                              return (
                                <BrandTooltip key={sn.id} title={sn.label} placement="right" arrow>
                                  <button
                                    id={`tnav-${sn.id}`}
                                    onClick={() => sn.onClick()}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 9,
                                      width: 'calc(100% - 36px)',
                                      margin: '0 10px 0 26px',
                                      padding: '7px 10px',
                                      borderRadius: 8,
                                      background: childActive ? 'rgba(194,24,91,.18)' : 'transparent',
                                      border: 'none',
                                      fontFamily: 'var(--wf)',
                                      fontSize: 12.5,
                                      color: childActive ? '#fff' : 'rgba(255,255,255,.5)',
                                      fontWeight: childActive ? 700 : 500,
                                      cursor: 'pointer',
                                      textAlign: 'left',
                                      transition: 'all .12s',
                                    }}
                                  >
                                    <I n={sn.icon} s={13} c={childActive ? '#fff' : 'rgba(255,255,255,.35)'} />
                                    <span
                                      style={{
                                        flex: 1,
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }}
                                    >
                                      {sn.label}
                                    </span>
                                  </button>
                                </BrandTooltip>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div style={{ flex: 1 }} />
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                  paddingTop: 10,
                  marginTop: 10,
                  borderTop: '1px solid rgba(255,255,255,.06)',
                }}
              >
                {lowerNavItems.map((n) => {
                  // "Settings" is the only lowerNavItems entry with a contextual
                  // sub-nav (Account/Security/Brand Profile/Brand Playbook/
                  // Billing/Agency) — same accordion as the PRIMARY_NAV zones
                  // above, special-cased here rather than touching that shared
                  // loop since Help & Support (and Admin) stay plain links.
                  const zone = n.id === 'settings' ? ('settings' as const) : undefined;
                  const isExpanded = zone != null && expandedSection === zone;
                  const active = zone ? activeSection === zone : nav === n.id;
                  return (
                    <div key={n.id}>
                      <BrandTooltip title={n.tooltip} placement="right" arrow>
                        <button
                          id={`tnav-${n.id}`}
                          onClick={() => {
                            // Toggle: clicking an already-open section collapses it
                            // instead of being a no-op that only another tab's click
                            // could undo.
                            if (zone) setExpandedSection((prev) => (prev === zone ? null : zone));
                            goTo(n.id);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            width: zone ? 'calc(100% - 20px)' : undefined,
                            margin: '0 10px',
                            // Matches every other accordion row above (Content Studio,
                            // Campaign Manager, etc.) — this used to be a fainter,
                            // differently-colored highlight, the one thing that made
                            // Settings look like a different kind of nav item instead
                            // of the same pattern everything else here already uses.
                            padding: '9px 12px',
                            borderRadius: 9,
                            background: active ? '#C2185B' : 'transparent',
                            border: 'none',
                            fontFamily: 'var(--wf)',
                            fontSize: 13,
                            color: active ? '#fff' : 'rgba(255,255,255,.55)',
                            fontWeight: active ? 700 : 500,
                            cursor: 'pointer',
                            textAlign: 'left',
                            transition: 'all .12s',
                          }}
                        >
                          <I n={n.icon} s={15} c={active ? '#fff' : 'rgba(255,255,255,.4)'} />
                          <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {n.label}
                          </span>
                          {zone && (
                            <span
                              style={{
                                display: 'inline-flex',
                                transition: 'transform .15s',
                                transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                              }}
                            >
                              <I n="chevronRight" s={12} c={active ? '#fff' : 'rgba(255,255,255,.35)'} />
                            </span>
                          )}
                        </button>
                      </BrandTooltip>
                      {zone && (
                        <div
                          style={{
                            maxHeight: isExpanded ? 320 : 0,
                            overflow: 'hidden',
                            transition: 'max-height .25s ease',
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, padding: '3px 0 5px' }}>
                            {SECTION_META[zone].subNav.map((sn) => (
                              <BrandTooltip key={sn.id} title={sn.label} placement="right" arrow>
                                <button
                                  id={`tnav-${sn.id}`}
                                  onClick={() => sn.onClick()}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 9,
                                    width: 'calc(100% - 36px)',
                                    margin: '0 10px 0 26px',
                                    padding: '7px 10px',
                                    borderRadius: 8,
                                    background: sn.active ? 'rgba(194,24,91,.18)' : 'transparent',
                                    border: 'none',
                                    fontFamily: 'var(--wf)',
                                    fontSize: 12.5,
                                    color: sn.active ? '#fff' : 'rgba(255,255,255,.5)',
                                    fontWeight: sn.active ? 700 : 500,
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                    transition: 'all .12s',
                                  }}
                                >
                                  <I n={sn.icon} s={13} c={sn.active ? '#fff' : 'rgba(255,255,255,.35)'} />
                                  <span
                                    style={{
                                      flex: 1,
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                    }}
                                  >
                                    {sn.label}
                                  </span>
                                </button>
                              </BrandTooltip>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <div
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px 0',
                marginTop: 14,
                borderTop: '1px solid rgba(255,255,255,.05)',
              }}
            >
              {switcherOpen && switcherBrands && switcherBrands.length > 1 && (
                <div onClick={() => setSwitcherOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 998 }} />
              )}
              <div
                onClick={() => {
                  if (switcherBrands && switcherBrands.length > 1) setSwitcherOpen((o) => !o);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  cursor: switcherBrands && switcherBrands.length > 1 ? 'pointer' : 'default',
                  position: 'relative',
                }}
              >
                {profile?.logo_url ? (
                  <img
                    src={profile.logo_url}
                    alt="logo"
                    style={{ width: 30, height: 30, borderRadius: '50%', objectFit: 'cover' }}
                  />
                ) : (
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: '50%',
                      background: 'linear-gradient(135deg,#880E4F,#C2185B)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <span style={{ color: '#fff', fontWeight: 700, fontSize: 11 }}>{brandInitials}</span>
                  </div>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 12,
                      color: 'rgba(255,255,255,.75)',
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {brandName}
                  </div>
                  <div style={{ fontSize: 10, color: 'rgba(255,255,255,.2)', textTransform: 'capitalize' }}>
                    {userDetails?.subscriptionTier || 'Free'} Plan
                  </div>
                </div>
                {switcherBrands && switcherBrands.length > 1 && <I n="chevronRight" s={13} c="rgba(255,255,255,.3)" />}
                {switcherOpen && switcherBrands && switcherBrands.length > 1 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      position: 'absolute',
                      bottom: '100%',
                      left: 0,
                      marginBottom: 10,
                      width: 220,
                      background: '#231227',
                      border: '1px solid rgba(255,255,255,.08)',
                      borderRadius: 10,
                      boxShadow: '0 8px 24px rgba(0,0,0,.4)',
                      overflow: 'hidden',
                      zIndex: 999,
                    }}
                  >
                    <div
                      style={{
                        padding: '8px 12px',
                        fontSize: 10,
                        fontWeight: 700,
                        color: 'rgba(255,255,255,.3)',
                        textTransform: 'uppercase',
                      }}
                    >
                      Switch brand
                    </div>
                    {switcherBrands.map((b) => {
                      const active = b.brand_id === getActiveBrandId();
                      return (
                        <button
                          key={b.brand_id}
                          onClick={() => {
                            setSwitcherOpen(false);
                            if (active) return;
                            setActiveBrandId(b.brand_id);
                            window.location.assign('/workspace');
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            width: '100%',
                            padding: '9px 12px',
                            background: active ? 'rgba(233,30,99,.12)' : 'transparent',
                            border: 'none',
                            color: active ? '#fce4ec' : 'rgba(255,255,255,.65)',
                            fontSize: 13,
                            fontWeight: active ? 600 : 400,
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {b.name}
                          </span>
                          {active && <I n="check" s={13} c="#E91E63" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <button
                onClick={logoutUser}
                title="Logout"
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}
              >
                <I n="logout" s={14} c="rgba(255,255,255,.2)" />
              </button>
            </div>
          </div>
        )}

        {/* MAIN */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* Topbar */}
          <div
            style={{
              padding: isMobile ? '8px 14px' : '9px 24px',
              background: '#fff',
              borderBottom: '1px solid #edecea',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              rowGap: 6,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 7 : 9, minWidth: 0, flexShrink: 1 }}>
              {isMobile && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginRight: 4, flexShrink: 0 }}>
                  {/* The real app logo, same file the desktop sidebar uses — this used
                      to be a hand-drawn "U" square standing in for it, so mobile and
                      desktop showed two different marks for the same brand. */}
                  <img
                    src="/images/urilogo-nobg.png"
                    alt="URI Social"
                    style={{ width: 24, height: 24, objectFit: 'contain', flexShrink: 0 }}
                  />
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#111', whiteSpace: 'nowrap' }}>
                    URI <span style={{ fontWeight: 400, color: '#999' }}>Social</span>
                  </span>
                </div>
              )}
              {/* Product-restructure redesign: the old rotating "URI Agent is
                  active" status line lived here — replaced with a real quick
                  search (Cmd/Ctrl+K), matching the approved design. */}
              {!isMobile && (
                <div style={{ position: 'relative', width: 'min(420px, 100%)' }}>
                  <svg
                    width={15}
                    height={15}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#9CA3AF"
                    strokeWidth="2"
                    style={{
                      position: 'absolute',
                      left: 11,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      pointerEvents: 'none',
                    }}
                  >
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onFocus={() => setSearchOpen(true)}
                    onBlur={() => setTimeout(() => setSearchOpen(false), 120)}
                    placeholder="Search anything... (content, campaigns, messages, insights)"
                    style={{
                      width: '100%',
                      height: 34,
                      padding: '0 52px 0 34px',
                      borderRadius: 9,
                      border: '1px solid #E5E3DF',
                      background: '#F9F8F6',
                      fontSize: 12.5,
                      fontFamily: 'var(--wf)',
                      color: '#1A1523',
                      outline: 'none',
                    }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      right: 8,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      fontSize: 10,
                      fontWeight: 600,
                      color: '#9CA3AF',
                      border: '1px solid #E5E3DF',
                      borderRadius: 5,
                      padding: '2px 5px',
                      background: '#fff',
                      pointerEvents: 'none',
                    }}
                  >
                    Ctrl K
                  </span>
                  {searchOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        marginTop: 6,
                        width: '100%',
                        minWidth: 260,
                        background: '#fff',
                        border: '1px solid #E5E3DF',
                        borderRadius: 10,
                        boxShadow: '0 10px 30px rgba(0,0,0,.12)',
                        overflow: 'hidden',
                        zIndex: 60,
                      }}
                    >
                      {searchableDestinations
                        .filter((n) => n.label.toLowerCase().includes(searchQuery.trim().toLowerCase()))
                        .map((n) => (
                          <button
                            key={n.id}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              if ('onClick' in n) {
                                (n as { onClick: () => void }).onClick();
                              } else {
                                goTo(n.id);
                              }
                              setSearchQuery('');
                              setSearchOpen(false);
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 9,
                              width: '100%',
                              padding: '9px 12px',
                              border: 'none',
                              background: 'transparent',
                              cursor: 'pointer',
                              fontFamily: 'var(--wf)',
                              fontSize: 12.5,
                              color: '#1A1523',
                              textAlign: 'left',
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = '#F9F8F6')}
                            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                          >
                            <I n={n.icon} s={13} c="#9CA3AF" />
                            {n.label}
                          </button>
                        ))}
                      {searchableDestinations.filter((n) =>
                        n.label.toLowerCase().includes(searchQuery.trim().toLowerCase())
                      ).length === 0 && (
                        <div style={{ padding: '10px 12px', fontSize: 12, color: '#9CA3AF' }}>
                          No destinations match &ldquo;{searchQuery}&rdquo;. Searching content, campaigns and messages
                          directly isn&apos;t wired up yet.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {!isMobile && (
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <button
                    onClick={() => setCreateOpen((o) => !o)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '8px 14px',
                      borderRadius: 9,
                      border: 'none',
                      background: '#C2185B',
                      color: '#fff',
                      fontSize: 12.5,
                      fontWeight: 700,
                      fontFamily: 'var(--wf)',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <I n="plus" s={13} c="#fff" />
                    Create
                    <I n="chevronRight" s={11} c="rgba(255,255,255,.7)" />
                  </button>
                  {createOpen && (
                    <>
                      <div onClick={() => setCreateOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 59 }} />
                      <div
                        style={{
                          position: 'absolute',
                          top: '100%',
                          right: 0,
                          marginTop: 6,
                          width: 200,
                          background: '#fff',
                          border: '1px solid #E5E3DF',
                          borderRadius: 10,
                          boxShadow: '0 10px 30px rgba(0,0,0,.12)',
                          overflow: 'hidden',
                          zIndex: 60,
                        }}
                      >
                        {[
                          { id: 'schedule', icon: 'edit', label: 'New post' },
                          { id: 'campaign-wizard', icon: 'megaphone', label: 'New campaign' },
                          { id: 'blog', icon: 'book', label: 'New blog post' },
                        ]
                          .filter((opt) => !isHiddenOnProd(opt.id))
                          .map((opt) => (
                            <button
                              key={opt.id}
                              onClick={() => {
                                setCreateOpen(false);
                                goTo(opt.id);
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 9,
                                width: '100%',
                                padding: '9px 12px',
                                border: 'none',
                                background: 'transparent',
                                cursor: 'pointer',
                                fontFamily: 'var(--wf)',
                                fontSize: 12.5,
                                color: '#1A1523',
                                textAlign: 'left',
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.background = '#F9F8F6')}
                              onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                            >
                              <I n={opt.icon} s={13} c="#9CA3AF" />
                              {opt.label}
                            </button>
                          ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
            <div
              id="tour-notification-area"
              style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0, flexWrap: 'wrap' }}
            >
              {/* Utility toolbar — Edit Brand Setup, Clear conversation. Chat-page
                  specific now that Settings has its own primary sidebar button
                  (PRIMARY_NAV/LOWER_NAV) — showing it everywhere would duplicate
                  that and clutter the new design's clean top bar. */}
              {nav === 'workspace' && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'stretch',
                    border: '1px solid #e5e3df',
                    borderRadius: 9,
                    overflow: 'hidden',
                    background: '#fff',
                    flexShrink: 0,
                  }}
                >
                  <button
                    onClick={() => router.push('/settings/social-accounts/')}
                    title="Social Accounts"
                    onMouseEnter={(e) => (e.currentTarget.style.background = '#f7f6f5')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    style={{
                      width: isMobile ? 34 : 32,
                      height: isMobile ? 34 : 32,
                      border: 'none',
                      borderRight: '1px solid #edecea',
                      background: 'transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'background .15s',
                    }}
                  >
                    <I n="settings" s={14} c="#666" />
                  </button>
                  <button
                    onClick={() => {
                      // Same fix as MORE_NAV's own "Edit Brand Setup" above —
                      // /social-media/brand-setup/ is the first-run onboarding
                      // wizard and bounces straight to /workspace/ once
                      // onboarding is done, which it always is by the time
                      // this toolbar is even visible. Live-reported twice:
                      // routing to Settings > Brand Profile (first fix) was
                      // also wrong — "Brand Setup" means Brand Playbook.
                      setNav('playbook');
                      router.replace('/workspace/?tab=playbook', {
                        scroll: false,
                      } as Parameters<typeof router.replace>[1]);
                    }}
                    title="Edit Brand Setup"
                    onMouseEnter={(e) => (e.currentTarget.style.background = '#f7f6f5')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    style={{
                      width: isMobile ? 34 : 32,
                      height: isMobile ? 34 : 32,
                      border: 'none',
                      borderRight: '1px solid #edecea',
                      background: 'transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'background .15s',
                    }}
                  >
                    <I n="edit" s={14} c="#666" />
                  </button>
                  <button
                    onClick={() => setClearConfirmOpen(true)}
                    title="Clear conversation"
                    onMouseEnter={(e) => (e.currentTarget.style.background = '#f7f6f5')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    style={{
                      width: isMobile ? 34 : 32,
                      height: isMobile ? 34 : 32,
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'background .15s',
                    }}
                  >
                    <I n="broom" s={14} c="#666" />
                  </button>
                </div>
              )}

              {/* Notification Bell */}
              <NotificationBell isMobile={isMobile} onViewAll={() => goTo('notifications')} />

              {/* Trial Badge — kept visible (compact) on mobile too. Hiding this
                  entirely used to mean there was no way to see remaining
                  credits on mobile short of opening Billing, including for
                  Jane herself when asked "how many credits do I have left". */}
              {userDetails?.trialActive && (
                <TrialBanner
                  daysRemaining={userDetails.trialDaysRemaining ?? 0}
                  creditsRemaining={userDetails.trialCreditsRemaining ?? 0}
                  onClick={() => goTo('billing')}
                  compact={isMobile}
                />
              )}

              {/* Credit Balance Badge — already compact enough for mobile as-is */}
              {!userDetails?.trialActive && <WorkspaceCreditBadge onClick={() => goTo('billing')} />}

              {/* Ad wallet balance — a different currency from credits (this funds real
                  ad spend), and it now moves during normal use because launching a
                  campaign debits it. Hidden on mobile, where header room is tight and
                  the credit badge is the one that must survive. */}
              {!isMobile && <WorkspaceAdWalletBadge onClick={() => goTo('campaign-wallet')} />}

              {/* Profile Dropdown */}
              <WorkspaceProfileDropdown onNavigate={goTo} onLogout={logoutUser} />
            </div>
          </div>

          {/* Trial ending banner (≤24h remaining) */}
          {userDetails?.trialActive && (userDetails.trialHoursRemaining ?? 999) <= 24 && !trialEndingDismissed && (
            <TrialEndingBanner
              hoursRemaining={userDetails.trialHoursRemaining ?? 0}
              creditsRemaining={userDetails.trialCreditsRemaining ?? 0}
              onDismiss={() => setTrialEndingDismissed(true)}
            />
          )}

          {/* Mobile: the current section's sub-pages as an always-visible, scrollable tab
              row (same list the desktop sidebar and the title drawer use), so nobody has
              to discover that the page title opens a menu. */}
          {isMobile && activeSection && (SECTION_META[activeSection]?.subNav.length ?? 0) > 1 && (
            <div
              // Every section on view at once: the pills wrap onto a second line instead of
              // sliding sideways with the last one cut in half.
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
                padding: '8px 12px',
                background: '#fff',
                borderBottom: '1px solid #f0eeea',
                flexShrink: 0,
              }}
            >
              {SECTION_META[activeSection].subNav.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  data-subnav-active={n.active ? 'true' : undefined}
                  onClick={n.onClick}
                  style={{
                    flexShrink: 0,
                    padding: '6px 11px',
                    borderRadius: 999,
                    border: n.active ? 'none' : '1px solid #E5E7EB',
                    background: n.active ? '#C2185B' : '#fff',
                    color: n.active ? '#fff' : '#4B5563',
                    fontSize: 12,
                    fontWeight: n.active ? 700 : 600,
                    fontFamily: 'var(--wf)',
                    whiteSpace: 'nowrap',
                    cursor: 'pointer',
                  }}
                >
                  {n.label}
                </button>
              ))}
            </div>
          )}

          {/* Page content */}
          <div style={{ flex: 1, overflow: nav === 'workspace' ? 'hidden' : 'auto' }}>
            {nav === 'workspace' ? (
              <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                <div style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '14px 14px 8px' : '18px 24px 8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                    <div style={{ flex: 1, height: 1, background: '#edecea' }} />
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: '#ccc',
                        letterSpacing: 0.5,
                        textTransform: 'uppercase',
                      }}
                    >
                      {new Date().toLocaleDateString('en-US', {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                    <div style={{ flex: 1, height: 1, background: '#edecea' }} />
                  </div>
                  {feed.map((msg) => (
                    <div key={msg.id} style={{ marginBottom: 20 }}>
                      {msg.type === 'user' ? (
                        <div style={{ display: 'flex', gap: isMobile ? 6 : 10, justifyContent: 'flex-end' }}>
                          <div style={{ maxWidth: isMobile ? '88%' : 500 }}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'flex-end',
                                gap: 5,
                                marginBottom: 4,
                              }}
                            >
                              <span style={{ fontSize: 10.5, color: '#bbb' }}>{msg.time}</span>
                              <span style={{ fontSize: 12, fontWeight: 700, color: '#555' }}>You</span>
                            </div>
                            <div
                              style={{
                                padding: isMobile ? '9px 12px' : '11px 16px',
                                borderRadius: '14px 3px 14px 14px',
                                background: '#1a0a12',
                                color: '#f3d0df',
                                fontSize: 13,
                                lineHeight: 1.6,
                              }}
                            >
                              {msg.content}
                            </div>
                          </div>
                          {!isMobile && <UserAvatar size={30} initials={brandInitials} />}
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: isMobile ? 6 : 10, alignItems: 'flex-start' }}>
                          <JaneAvatar size={isMobile ? 26 : 30} />
                          <div style={{ maxWidth: isMobile ? '90%' : 560, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                              <span style={{ fontSize: 12, fontWeight: 700, color: '#C2185B' }}>URI Agent</span>
                              <span
                                style={{
                                  fontSize: 10,
                                  color: '#C2185B',
                                  background: 'rgba(194,24,91,.07)',
                                  padding: '1px 6px',
                                  borderRadius: 3,
                                  fontWeight: 600,
                                }}
                              >
                                AI
                              </span>
                              <span style={{ fontSize: 10.5, color: '#bbb' }}>{msg.time}</span>
                            </div>
                            <div
                              style={{
                                padding: '11px 16px',
                                borderRadius: '3px 14px 14px 14px',
                                background: '#fff',
                                border: '1px solid #edecea',
                                fontSize: 13,
                                lineHeight: 1.6,
                                color: '#333',
                              }}
                            >
                              {msg.content}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  {/* Typing dots — shown while waiting for first token */}
                  {typing && streamingText === null && (
                    <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
                      <JaneAvatar size={30} />
                      <div
                        style={{
                          padding: '12px 18px',
                          borderRadius: '3px 14px 14px 14px',
                          background: '#fff',
                          border: '1px solid #edecea',
                        }}
                      >
                        <div style={{ display: 'flex', gap: 4 }}>
                          {[0, 1, 2].map((i) => (
                            <div
                              key={i}
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                background: '#C2185B',
                                opacity: 0.4,
                                animation: `wTypeBounce 1.2s ${i * 0.15}s infinite`,
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                  {/* Streaming bubble — live text as tokens arrive */}
                  {streamingText !== null && (
                    <div
                      style={{
                        display: 'flex',
                        gap: isMobile ? 6 : 10,
                        alignItems: 'flex-start',
                        marginBottom: 20,
                      }}
                    >
                      <JaneAvatar size={isMobile ? 26 : 30} />
                      <div style={{ maxWidth: isMobile ? '90%' : 560, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#C2185B' }}>URI Agent</span>
                          <span
                            style={{
                              fontSize: 10,
                              color: '#C2185B',
                              background: 'rgba(194,24,91,.07)',
                              padding: '1px 6px',
                              borderRadius: 3,
                              fontWeight: 600,
                            }}
                          >
                            AI
                          </span>
                        </div>
                        <div
                          style={{
                            padding: '11px 16px',
                            borderRadius: '3px 14px 14px 14px',
                            background: '#fff',
                            border: '1px solid #edecea',
                            fontSize: 13,
                            lineHeight: 1.6,
                            color: '#333',
                          }}
                        >
                          <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                            {streamingText}
                            <span
                              style={{
                                display: 'inline-block',
                                width: 2,
                                height: '1em',
                                background: '#C2185B',
                                marginLeft: 2,
                                verticalAlign: 'text-bottom',
                                animation: 'wTypeBounce 1s infinite',
                              }}
                            />
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                  <div ref={feedEnd} />
                </div>
                <div
                  style={{
                    padding: isMobile
                      ? `8px 14px ${isMobile ? 'calc(8px + env(safe-area-inset-bottom, 0px))' : '16px'}`
                      : '10px 24px 16px',
                    background: 'linear-gradient(0deg,#f5f4f0 80%,transparent)',
                  }}
                >
                  {/* Hidden file input */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp,image/heic"
                    style={{ display: 'none' }}
                    onChange={handleFileSelect}
                  />

                  {/* Attachment thumbnail preview */}
                  {attachment && (
                    <div style={{ position: 'relative', display: 'inline-block', marginBottom: 6 }}>
                      <img
                        src={attachment.previewUrl}
                        alt="attachment preview"
                        style={{
                          height: 72,
                          width: 72,
                          objectFit: 'cover',
                          borderRadius: 8,
                          border: '1.5px solid #e5e3df',
                          opacity: attachment.uploading ? 0.5 : 1,
                        }}
                      />
                      {attachment.uploading && (
                        <div
                          style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 10,
                            color: '#666',
                            fontWeight: 600,
                          }}
                        >
                          uploading…
                        </div>
                      )}
                      <button
                        onClick={() => setAttachment(null)}
                        style={{
                          position: 'absolute',
                          top: -6,
                          right: -6,
                          width: 18,
                          height: 18,
                          borderRadius: '50%',
                          background: '#374151',
                          border: 'none',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: 0,
                        }}
                      >
                        <I n="x" s={10} c="#fff" />
                      </button>
                    </div>
                  )}

                  <div
                    id="tour-chat-input"
                    style={{
                      display: 'flex',
                      gap: 7,
                      alignItems: 'flex-end',
                      background: '#fff',
                      borderRadius: 13,
                      border: `1.5px solid ${attachment ? '#C2185B' : '#e5e3df'}`,
                      padding: '5px 5px 5px 16px',
                      boxShadow: '0 3px 16px rgba(0,0,0,.05)',
                      transition: 'border-color 0.2s',
                    }}
                  >
                    <button
                      onClick={() => fileInputRef.current?.click()}
                      disabled={attachment?.uploading}
                      title="Attach image"
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 7,
                        border: 'none',
                        background: 'transparent',
                        cursor: attachment?.uploading ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <I n="paperclip" s={16} c={attachment ? '#C2185B' : '#aaa'} />
                    </button>
                    <textarea
                      ref={textareaRef}
                      value={input}
                      onChange={(e) => {
                        setInput(e.target.value);
                        autoGrowTextarea();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          sendMsg();
                        }
                      }}
                      rows={1}
                      placeholder="Ask about your brand, strategy, audience, or anything else…"
                      style={{
                        flex: 1,
                        border: 'none',
                        outline: 'none',
                        fontSize: 13.5,
                        fontFamily: 'var(--wf)',
                        padding: '9px 0',
                        background: 'transparent',
                        color: '#222',
                        resize: 'none',
                        overflow: 'hidden',
                        lineHeight: 1.5,
                      }}
                    />
                    <button
                      onClick={sendMsg}
                      disabled={attachment?.uploading}
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 9,
                        border: 'none',
                        background: attachment?.uploading
                          ? '#eee'
                          : input.trim() || attachment?.uploadedUrl
                            ? '#C2185B'
                            : '#eee',
                        cursor: attachment?.uploading
                          ? 'not-allowed'
                          : input.trim() || attachment?.uploadedUrl
                            ? 'pointer'
                            : 'default',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        transition: 'background .2s',
                      }}
                    >
                      <I
                        n="send"
                        s={15}
                        c={attachment?.uploading ? '#ccc' : input.trim() || attachment?.uploadedUrl ? '#fff' : '#ccc'}
                      />
                    </button>
                  </div>
                  <div style={{ textAlign: 'center', marginTop: 5 }}>
                    <span style={{ fontSize: 10, color: '#ccc' }}>
                      URI Agent can make mistakes. Always review before publishing.
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              // Revenue is admin-only (hidden from the menu too). Opened directly by anyone
              // else it showed a red "Not authorized" — show the Campaign Overview instead.
              PAGES[nav === 'campaign-revenue' && !isAdsAdmin ? 'campaign-overview' : nav]
            )}
          </div>

          {/* Clear conversation confirmation dialog */}
          {clearConfirmOpen && (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0,0,0,0.4)',
                zIndex: 1500,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              onClick={() => setClearConfirmOpen(false)}
            >
              <div
                style={{
                  background: '#fff',
                  borderRadius: 16,
                  padding: 28,
                  width: 420,
                  maxWidth: '90vw',
                  boxShadow: '0 8px 40px rgba(0,0,0,0.18)',
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <p style={{ fontSize: 16, fontWeight: 700, color: '#111', margin: '0 0 8px' }}>Clear conversation?</p>
                <p style={{ fontSize: 13, color: '#6B7280', margin: '0 0 20px', lineHeight: 1.6 }}>
                  This will clear your current conversation with URI Agent. You&apos;ll start fresh. URI Agent will
                  still remember your brand profile and voice, but the chat history will be removed.
                </p>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => setClearConfirmOpen(false)}
                    style={{
                      padding: '8px 18px',
                      borderRadius: 8,
                      border: '1.5px solid #E5E7EB',
                      background: '#fff',
                      fontSize: 13,
                      fontWeight: 600,
                      color: '#374151',
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={clearConversation}
                    style={{
                      padding: '8px 20px',
                      borderRadius: 8,
                      border: 'none',
                      background: '#C2185B',
                      color: '#fff',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Clear conversation
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* BOTTOM NAV — mobile only */}
          {isMobile && (
            <div
              style={{
                display: 'flex',
                background: '#fff',
                borderTop: '1px solid #edecea',
                paddingBottom: 'env(safe-area-inset-bottom, 0px)',
                flexShrink: 0,
              }}
            >
              {MOBILE_TABS.map((t) => {
                // Campaigns stays lit on every Campaign Manager page, not just Overview.
                const isActive =
                  t.id === 'more'
                    ? moreOpen
                    : t.id === 'campaign-overview'
                      ? activeSection === 'campaign-manager'
                      : nav === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      if (t.id === 'more') {
                        setMoreOpen((o) => !o);
                      } else {
                        goTo(t.id);
                        setMoreOpen(false);
                      }
                    }}
                    style={{
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 2,
                      padding: '7px 0 5px',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      fontFamily: 'var(--wf)',
                    }}
                  >
                    <I n={t.icon} s={20} c={isActive ? '#C2185B' : '#bbb'} />
                    <span
                      style={{ fontSize: 9.5, fontWeight: isActive ? 700 : 500, color: isActive ? '#C2185B' : '#bbb' }}
                    >
                      {t.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* MORE DRAWER — mobile only */}
        {isMobile && moreOpen && (
          <>
            <div
              onClick={() => setMoreOpen(false)}
              style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.25)', zIndex: 200 }}
            />
            <div
              style={{
                position: 'fixed',
                bottom: 56,
                left: 0,
                right: 0,
                background: '#fff',
                borderRadius: '16px 16px 0 0',
                boxShadow: '0 -4px 24px rgba(0,0,0,.12)',
                zIndex: 201,
                paddingBottom: 'env(safe-area-inset-bottom, 0px)',
                // The drawer now lists every nav item the bottom bar can't hold,
                // so it has to scroll rather than run off the top of short screens.
                maxHeight: 'calc(100vh - 56px - 24px)',
                overflowY: 'auto',
              }}
            >
              {/* Handle */}
              <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 4px' }}>
                <div style={{ width: 36, height: 4, borderRadius: 2, background: '#e5e3df' }} />
              </div>
              {/* User card */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 18px 14px',
                  borderBottom: '1px solid #f0eeea',
                }}
              >
                {profile?.logo_url ? (
                  <img
                    src={profile.logo_url}
                    alt="logo"
                    style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }}
                  />
                ) : (
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: '50%',
                      background: 'linear-gradient(135deg,#880E4F,#C2185B)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <span style={{ color: '#fff', fontWeight: 700, fontSize: 13 }}>{brandInitials}</span>
                  </div>
                )}
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: '#111' }}>{brandName}</div>
                  <div style={{ fontSize: 11, color: '#999', textTransform: 'capitalize' }}>
                    {userDetails?.subscriptionTier || 'Free'} Plan
                  </div>
                </div>
              </div>
              {/* More nav items */}
              {MORE_NAV.filter((n) => !isHiddenOnProd(n.id)).map((n) => {
                const badge = n.id === 'notifications' ? unreadCount : undefined;
                // 'brand-setup' really lands on the Settings page (see its own
                // `target` above) — highlight against where it actually goes,
                // not its own list-only id.
                const activeId = n.target ?? n.id;
                const isActive = nav === activeId;
                return (
                  <button
                    key={n.id}
                    onClick={() => {
                      if (n.href) {
                        router.push(n.href);
                      } else if (n.target) {
                        setNav(n.target);
                        router.replace(`/workspace/?tab=${n.target}${n.anchor ? `&anchor=${n.anchor}` : ''}`, {
                          scroll: false,
                        } as Parameters<typeof router.replace>[1]);
                      } else {
                        goTo(n.id);
                      }
                      setMoreOpen(false);
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '14px 18px',
                      background: isActive ? 'rgba(194,24,91,.05)' : 'none',
                      border: 'none',
                      borderLeft: isActive ? '3px solid #E91E63' : '3px solid transparent',
                      cursor: 'pointer',
                      fontFamily: 'var(--wf)',
                      fontSize: 14,
                      fontWeight: isActive ? 600 : 500,
                      color: isActive ? '#C2185B' : '#333',
                      textAlign: 'left',
                    }}
                  >
                    <I n={n.icon} s={18} c={isActive ? '#C2185B' : '#888'} />
                    <span style={{ flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {n.label}
                    </span>
                    {badge != null && badge > 0 && (
                      <span
                        style={{
                          background: '#E91E63',
                          color: '#fff',
                          fontSize: 10,
                          fontWeight: 700,
                          padding: '1px 6px',
                          borderRadius: 4,
                        }}
                      >
                        {badge > 99 ? '99+' : badge}
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                onClick={() => {
                  logoutUser();
                  setMoreOpen(false);
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '14px 18px 18px',
                  background: 'none',
                  border: 'none',
                  borderTop: '1px solid #f0eeea',
                  cursor: 'pointer',
                  fontFamily: 'var(--wf)',
                  fontSize: 14,
                  fontWeight: 500,
                  color: '#999',
                  textAlign: 'left',
                  marginTop: 4,
                }}
              >
                <I n="logout" s={18} c="#ccc" />
                Sign out
              </button>
            </div>
          </>
        )}
      </div>

      {/* SECTION SUBNAV DRAWER — mobile only. Opened from the Topbar's section
          chip; lists the exact same subNav the desktop sidebar shows for
          whichever section (Content Studio, Campaign Manager, Performance,
          Settings, Connected Accounts) nav is currently inside — one source
          of truth for both platforms instead of a second, divergent list. */}
      {isMobile && sectionNavOpen && activeSection && (
        <>
          <div
            onClick={() => setSectionNavOpen(false)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.25)', zIndex: 200 }}
          />
          <div
            style={{
              position: 'fixed',
              bottom: 56,
              left: 0,
              right: 0,
              background: '#fff',
              borderRadius: '16px 16px 0 0',
              boxShadow: '0 -4px 24px rgba(0,0,0,.12)',
              zIndex: 201,
              paddingBottom: 'env(safe-area-inset-bottom, 0px)',
              maxHeight: 'calc(100vh - 56px - 24px)',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 4px' }}>
              <div style={{ width: 36, height: 4, borderRadius: 2, background: '#e5e3df' }} />
            </div>
            <div
              style={{
                padding: '4px 18px 10px',
                fontSize: 12,
                fontWeight: 700,
                color: '#9CA3AF',
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                borderBottom: '1px solid #f0eeea',
              }}
            >
              {SECTION_META[activeSection].label}
            </div>
            {SECTION_META[activeSection].subNav.map((n) => (
              <button
                key={n.id}
                onClick={() => {
                  n.onClick();
                  setSectionNavOpen(false);
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '14px 18px',
                  background: n.active ? 'rgba(194,24,91,.05)' : 'none',
                  border: 'none',
                  borderLeft: n.active ? '3px solid #E91E63' : '3px solid transparent',
                  cursor: 'pointer',
                  fontFamily: 'var(--wf)',
                  fontSize: 14,
                  fontWeight: n.active ? 600 : 500,
                  color: n.active ? '#C2185B' : '#333',
                  textAlign: 'left',
                }}
              >
                <I n={n.icon} s={18} c={n.active ? '#C2185B' : '#888'} />
                {n.label}
              </button>
            ))}
          </div>
        </>
      )}

      {/* Guided Tour */}
      {/* The tour waits for the plan popup: its full-screen "click to skip" layer
          sat above the popup and made its buttons unclickable. */}
      {tourOpen && !isMobile && !trialExpiredOpen && nav === 'workspace' && <GuidedTour onDone={closeTour} />}

      {/* Trial Expired Modal */}
      <TrialExpiredModal
        open={trialExpiredOpen}
        reason={planPromptReason ?? 'no_plan'}
        trialEndDate={userDetails?.trialEndDate}
        onClose={() => {
          setTrialExpiredOpen(false);
          try {
            if (planPromptReason) localStorage.setItem(planPromptKey(planPromptReason), new Date().toISOString());
          } catch {
            // storage unavailable — it simply may show again next visit
          }
        }}
      />

      {/* Email Verification Modal */}
      <VerifyEmailModal open={showVerifyModal} onClose={() => setShowVerifyModal(false)} />
    </>
  );
}
