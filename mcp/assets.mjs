// Deliberately exclude the playground catalog, user-created games and custom artwork.
export const art = [
  'bloom', 'concourse-front', 'concourse', 'dock-front', 'dock', 'fuse', 'garden-front',
  'garden', 'gardener', 'maintenance-front', 'maintenance', 'mara', 'mark', 'multitool',
  'observatory-front', 'observatory', 'pass', 'pip', 'rain', 'tea',
].map(name => 'art/' + name + '.svg');
export const siteFiles = [
  ...art, 'art/lantern.png', 'art/winding-key.svg', 'games/last-light/game.yaml', 'games/glasshouse/game.yaml', 'games/last-shift/game.yaml',
  ...['DM-Sans-OFL', 'Space-Grotesk-OFL', 'marked-MIT', 'wayfarer-MIT', 'yaml-ISC', 'zod-MIT']
    .map(name => 'licenses/' + name + '.txt'),
];
