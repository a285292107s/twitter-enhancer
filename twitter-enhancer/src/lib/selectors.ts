export const SEL = {
  primaryColumn: '[data-testid="primaryColumn"]',
  sidebarColumn: '[data-testid="sidebarColumn"]',
  cell: '[data-testid="cellInnerDiv"]',
  tweet: 'article[data-testid="tweet"]',
  articleReadView: 'article[data-testid="twitterArticleReadView"]',
  mediaViewer: '[role="dialog"]',
  tweetText: '[data-testid="tweetText"]',
  tweetPhoto: '[data-testid="tweetPhoto"]',
  videoPlayer: '[data-testid="videoPlayer"]',
  scrollSnapList: '[data-testid="ScrollSnap-List"]',
  carouselPrevButton: '[data-testid="ScrollSnap-prevButtonWrapper"]',
  carouselNextButton: '[data-testid="ScrollSnap-nextButtonWrapper"]',
  grokDrawer: '[data-testid="GrokDrawer"]',
  grokDrawerHeader: '[data-testid="GrokDrawerHeader"]',
  chatDrawer: '[data-testid="chat-drawer-root"]',
  actionBar: '[data-testid="reply"],[data-testid="retweet"],[data-testid="like"],[data-testid="unlike"],[data-testid="bookmark"]',
  navTabAnchor: '[data-testid^="AppTabBar_"]',
} as const;

export const LOGO_SELECTOR = 'a[aria-label="X"]';
