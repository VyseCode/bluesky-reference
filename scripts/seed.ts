import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { connectDB } from "../src/lib/db";
import { User, Post, Follow, Like, Repost, Feed, FeedLike, StarterPack, StarterPackLike, ModList, Notification } from "../src/lib/models";

const DEMO_PASSWORD = "Demo1234!";

function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(42);
const pick = <T,>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];

type SeedUser = {
  handle: string;
  displayName: string;
  bio: string;
  avatarColor: string;
  bannerColor: string;
  daysAgo: number;
};

const USERS: SeedUser[] = [
  { handle: "maya.atmos.test", displayName: "Maya Chen", bio: "Product designer. Building calm software. She/her.", avatarColor: "#0085ff", bannerColor: "#7dd3fc", daysAgo: 400 },
  { handle: "leo.atmos.test", displayName: "Leo Park", bio: "Film photographer. Chasing golden hour.", avatarColor: "#f59e0b", bannerColor: "#fde68a", daysAgo: 380 },
  { handle: "priya.atmos.test", displayName: "Priya Nair", bio: "Data journalist. Feeds, charts, and receipts.", avatarColor: "#8b5cf6", bannerColor: "#ddd6fe", daysAgo: 360 },
  { handle: "sam.atmos.test", displayName: "Sam Okafor", bio: "Indie hacker. Ships on Fridays, regrets on Mondays.", avatarColor: "#00ba7c", bannerColor: "#a7f3d0", daysAgo: 340 },
  { handle: "ines.atmos.test", displayName: "Inés Duarte", bio: "Botanist & illustrator. Drawing every plant in Lisbon.", avatarColor: "#ec4899", bannerColor: "#fbcfe8", daysAgo: 320 },
  { handle: "kenji.atmos.test", displayName: "Kenji Mori", bio: "Type designer. Kerning is a personality.", avatarColor: "#6366f1", bannerColor: "#c7d2fe", daysAgo: 300 },
  { handle: "zoe.atmos.test", displayName: "Zoe Alvarez", bio: "Trail runner. Ultramarathon enjoyer (allegedly).", avatarColor: "#f97316", bannerColor: "#fed7aa", daysAgo: 290 },
  { handle: "omar.atmos.test", displayName: "Omar Haddad", bio: "Chef. Sourdough whisperer.", avatarColor: "#14b8a6", bannerColor: "#99f6e4", daysAgo: 270 },
  { handle: "lena.atmos.test", displayName: "Lena Fischer", bio: "Architect. Brutalism apologist.", avatarColor: "#0ea5e9", bannerColor: "#bae6fd", daysAgo: 250 },
  { handle: "diego.atmos.test", displayName: "Diego Ramos", bio: "Music producer. Modular synth hoarder.", avatarColor: "#f91880", bannerColor: "#f9a8d4", daysAgo: 230 },
  { handle: "aisha.atmos.test", displayName: "Aisha Bello", bio: "Astrophysicist. Saturn's biggest fan.", avatarColor: "#8b5cf6", bannerColor: "#ddd6fe", daysAgo: 210 },
  { handle: "tom.atmos.test", displayName: "Tom Becker", bio: "Woodworker. Dovetails or nothing.", avatarColor: "#b45309", bannerColor: "#fde68a", daysAgo: 190 },
  { handle: "nina.atmos.test", displayName: "Nina Petrova", bio: "Chess coach. Blundering so you don't have to.", avatarColor: "#dc2626", bannerColor: "#fecaca", daysAgo: 170 },
  { handle: "raj.atmos.test", displayName: "Raj Mehta", bio: "Open-source maintainer. PRs welcome.", avatarColor: "#059669", bannerColor: "#a7f3d0", daysAgo: 150 },
  { handle: "elsa.atmos.test", displayName: "Elsa Lindqvist", bio: "Climate scientist. Ice cores & long walks.", avatarColor: "#0284c7", bannerColor: "#bae6fd", daysAgo: 130 },
  { handle: "marcus.atmos.test", displayName: "Marcus Webb", bio: "Comedian. Bombing nightly since 2019.", avatarColor: "#7c3aed", bannerColor: "#ddd6fe", daysAgo: 110 },
  { handle: "yuki.atmos.test", displayName: "Yuki Tanaka", bio: "Ceramicist. Glaze nerd.", avatarColor: "#db2777", bannerColor: "#fbcfe8", daysAgo: 90 },
  { handle: "felix.atmos.test", displayName: "Felix Grant", bio: "Urban cyclist. Fixie, obviously.", avatarColor: "#ea580c", bannerColor: "#fed7aa", daysAgo: 70 },
];

const POST_TEXTS: string[] = [
  "Golden hour in the hills today. No filter needed when the light does all the work. #photography",
  "Shipped a tiny feature this morning and it already feels like it was always there. That's the good stuff.",
  "Unpopular opinion: the best design system is a shared vocabulary, not a component library.",
  "Ran 32km before sunrise. Legs are gone but the playlist was perfect. #running",
  "My sourdough starter finally doubled in 4 hours. We named him Clint Yeastwood.",
  "Sketching the fern by the window again. Day 214 of drawing every plant in the neighbourhood. #botany",
  "Kerning matters. Look at the space between T and o in any bad logo and tell me it doesn't.",
  "New glaze test: ash over tenmoku. The kiln gods were kind today. #ceramics",
  "Saturn was visible from the roof last night. Rings so sharp you could hear them. #astronomy",
  "Hot take: brutalist buildings age better than glass towers. Fight me. #architecture",
  "Modular patch of the week: a sequencer driving a filter that sounds like rain on a tin roof.",
  "Dovetail practice, attempt #47. The pins are finally tight enough to hold without glue.",
  "Ice core data from 2019 just got published. The melt signal is stronger than our models predicted. #climate",
  "Blundered a winning rook endgame today so my students could learn from my pain. #chess",
  "Open source maintenance is 10% code, 90% kind replies to confused issues. Wouldn't trade it.",
  "Comedy club update: the heckler brought a notebook. I respect it. I fear it.",
  "Cycling to the studio beats the metro every single time. #cycling",
  "Reading about feed algorithms so I can build better ones. Transparency is a feature, not a bug.",
  "The new community garden opens Saturday. Bring gloves, leave with tomatoes. #gardening",
  "Film scan day! Portra 400 never misses. #photography #film",
  "We redesigned the onboarding and support tickets dropped 40%. Boring work, huge payoff.",
  "First marathon training block done. 6am alarms remain undefeated.",
  "Fermentation station update: kimchi, kraut, and a suspicious jar of pickled plums.",
  "The library's brutalist wing at dusk. Concrete has never looked softer. #architecture",
  "A new typeface just dropped and the italic 'a' is a work of art. #typography",
  "Jupiter's moons through a borrowed telescope. Ganymede is a world, not a dot. #astronomy",
  "Studio tour: wheels, wedges, and 40kg of stoneware clay. #ceramics",
  "Fixed a 6-year-old bug in our parser today. The test that caught it was written by a stranger. Thank you, internet.",
  "Trail conditions report: muddy, glorious, exactly as promised. #running",
  "Recipe testing: brown butter chocolate chip cookies, batch 12. The secret is patience and flaky salt.",
  "Just finished a poster series on endangered alpine plants. Prints soon. #botany",
  "Golden hour, film camera, one roll left. Make it count. #photography",
  "Data viz pet peeve: pie charts with 14 slices. Use a bar chart, coward. #dataviz",
  "Synth diary: feedback delay + spring reverb = instant nostalgia machine.",
  "Chess puzzle of the day: white to play and mate in 3. No engine allowed. #chess",
  "Our open-source release got its 1000th star today. Small numbers, big feelings.",
  "The glacier retreat photos from 1998 vs 2024 side by side are sobering. #climate",
  "New bit about airport bookstores killed last night. The crowd gasped at the prices bit.",
  "Bike lane victory on 5th Ave! Protected lanes save lives. #cycling",
  "Feed builder idea: let people mix keywords with accounts they trust. Preview before you pin. #feeds",
  "Tomato season is a personality trait and I accept that. #gardening",
  "Darkroom day: contact sheets everywhere, chemicals everywhere, happiness everywhere. #film",
  "Design review insight: the empty state is a feature. Write it like one.",
  "Long run fueling experiment: dates + sea salt. Revolutionary? No. Effective? Yes.",
  "Miso caramel is real and it is spectacular. Recipe in the replies.",
  "The concrete poetry of a parking garage at 7am. #architecture",
  "Variable font axes are underrated. Weight 340, width 87 — chef's kiss. #typography",
  "Telescope night: Saturn, Jupiter, and one very confused owl. #astronomy",
  "Trimming the bonsai juniper. It forgives me eventually. #botany",
  "Studio playlist is 90% jazz and 10% guilty pleasures. No further questions.",
];

const REPLY_TEXTS: string[] = [
  "This is exactly the energy I needed today.",
  "Hard agree. Saving this for our next design review.",
  "The light in that photo is unreal. What film stock?",
  "Tried this last week and can confirm it works.",
  "Counterpoint: it depends on the team size, but mostly yes.",
  "Adding this to the reading list immediately.",
  "We ran the same experiment and got the same result!",
  "Beautiful. Frame it.",
  "Okay but what about the second-order effects?",
  "This deserves way more reach. Reposting.",
];

async function upsertUser(u: SeedUser, passwordHash: string) {
  const now = Date.now();
  const createdAt = new Date(now - u.daysAgo * 24 * 3600 * 1000);
  await User.updateOne(
    { seedKey: `user-${u.handle}` },
    {
      $setOnInsert: {
        seedKey: `user-${u.handle}`,
        email: `${u.handle.split(".")[0]}@atmos.test`,
        password: passwordHash,
        handle: u.handle,
        displayName: u.displayName,
        bio: u.bio,
        avatarColor: u.avatarColor,
        bannerColor: u.bannerColor,
        createdAt,
      },
    },
    { upsert: true },
  );
  return User.findOne({ seedKey: `user-${u.handle}` }).lean();
}

async function main() {
  const dbName = mongoose.connection.name;
  void dbName;
  await connectDB();
  const conn = mongoose.connection;
  const name = conn.name;
  if (!name.endsWith("_ref") || process.env.NODE_ENV === "production") {
    throw new Error(`Refusing to seed unexpected database: ${name}`);
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const users: Record<string, mongoose.Types.ObjectId> = {};
  for (const u of USERS) {
    const doc = await upsertUser(u, passwordHash);
    users[u.handle] = doc!._id as mongoose.Types.ObjectId;
  }

  // Follows: maya follows a curated set; others follow a few each.
  const followPairs: [string, string][] = [];
  const mayaFollows = ["leo.atmos.test", "priya.atmos.test", "sam.atmos.test", "ines.atmos.test", "kenji.atmos.test", "zoe.atmos.test", "omar.atmos.test", "aisha.atmos.test", "raj.atmos.test", "yuki.atmos.test"];
  for (const t of mayaFollows) followPairs.push(["maya.atmos.test", t]);
  const extra: Record<string, string[]> = {
    "leo.atmos.test": ["maya.atmos.test", "ines.atmos.test", "yuki.atmos.test"],
    "priya.atmos.test": ["maya.atmos.test", "sam.atmos.test", "raj.atmos.test", "elsa.atmos.test"],
    "sam.atmos.test": ["maya.atmos.test", "priya.atmos.test", "raj.atmos.test"],
    "ines.atmos.test": ["maya.atmos.test", "leo.atmos.test", "yuki.atmos.test"],
    "kenji.atmos.test": ["maya.atmos.test", "lena.atmos.test"],
    "zoe.atmos.test": ["maya.atmos.test", "felix.atmos.test"],
    "omar.atmos.test": ["maya.atmos.test", "ines.atmos.test"],
    "aisha.atmos.test": ["maya.atmos.test", "elsa.atmos.test"],
    "raj.atmos.test": ["sam.atmos.test", "priya.atmos.test", "maya.atmos.test"],
    "yuki.atmos.test": ["ines.atmos.test", "leo.atmos.test", "maya.atmos.test"],
    "lena.atmos.test": ["kenji.atmos.test", "maya.atmos.test"],
    "diego.atmos.test": ["maya.atmos.test", "zoe.atmos.test"],
    "tom.atmos.test": ["maya.atmos.test", "omar.atmos.test"],
    "nina.atmos.test": ["maya.atmos.test", "raj.atmos.test"],
    "elsa.atmos.test": ["aisha.atmos.test", "priya.atmos.test"],
    "marcus.atmos.test": ["maya.atmos.test", "diego.atmos.test"],
    "felix.atmos.test": ["zoe.atmos.test", "maya.atmos.test"],
  };
  for (const [from, tos] of Object.entries(extra)) for (const t of tos) followPairs.push([from, t]);

  for (const [from, to] of followPairs) {
    const res = await Follow.updateOne(
      { seedKey: `follow-${from}-${to}` },
      {
        $setOnInsert: {
          seedKey: `follow-${from}-${to}`,
          followerId: users[from],
          followingId: users[to],
          createdAt: new Date(Date.now() - Math.floor(rand() * 60) * 24 * 3600 * 1000),
        },
      },
      { upsert: true },
    );
    void res;
  }

  // Posts: 56 top-level posts spread over the last 14 days.
  const postIds: mongoose.Types.ObjectId[] = [];
  const handles = USERS.map((u) => u.handle);
  const now = Date.now();
  for (let i = 0; i < 56; i++) {
    const authorHandle = pick(handles);
    const text = POST_TEXTS[i % POST_TEXTS.length];
    const createdAt = new Date(now - Math.floor(rand() * 14 * 24 * 3600 * 1000) - i * 3600 * 1000);
    const viewsCount = Math.floor(rand() * 900) + 20;
    const seedKey = `post-${i}`;
    const existing = await Post.findOne({ seedKey }).select("_id").lean();
    if (existing) {
      postIds.push(existing._id as mongoose.Types.ObjectId);
      continue;
    }
    const doc = await Post.create({
      seedKey,
      authorId: users[authorHandle],
      text,
      createdAt,
      viewsCount,
    });
    postIds.push(doc._id as mongoose.Types.ObjectId);
  }

  // Replies: 2-3 per post for the first 20 posts.
  for (let i = 0; i < 20; i++) {
    const parentId = postIds[i];
    const parent = await Post.findById(parentId).select("authorId createdAt").lean();
    if (!parent) continue;
    const n = 2 + Math.floor(rand() * 2);
    for (let j = 0; j < n; j++) {
      const authorHandle = pick(handles);
      const replyText = pick(REPLY_TEXTS);
      const jitterMs = Math.floor(rand() * 1800) * 1000;
      const viewsCount = Math.floor(rand() * 200) + 5;
      const seedKey = `reply-${i}-${j}`;
      if (await Post.exists({ seedKey })) continue;
      const createdAt = new Date(parent.createdAt.getTime() + (j + 1) * 3600 * 1000 + jitterMs);
      await Post.create({
        seedKey,
        authorId: users[authorHandle],
        text: replyText,
        replyToId: parentId,
        createdAt,
        viewsCount,
      });
    }
  }

  // Likes & reposts on top-level posts.
  for (let i = 0; i < postIds.length; i++) {
    const postId = postIds[i];
    const likers = new Set<string>();
    const nLikes = Math.floor(rand() * 8);
    for (let k = 0; k < nLikes; k++) likers.add(pick(handles));
    for (const h of likers) {
      const seedKey = `like-${postId}-${h}`;
      const res = await Like.updateOne(
        { seedKey },
        { $setOnInsert: { seedKey, userId: users[h], postId, createdAt: new Date(now - Math.floor(rand() * 10) * 24 * 3600 * 1000) } },
        { upsert: true },
      );
      void res;
    }
    const reposters = new Set<string>();
    const nReposts = Math.floor(rand() * 3);
    for (let k = 0; k < nReposts; k++) reposters.add(pick(handles));
    for (const h of reposters) {
      const seedKey = `repost-${postId}-${h}`;
      const res = await Repost.updateOne(
        { seedKey },
        { $setOnInsert: { seedKey, userId: users[h], postId, createdAt: new Date(now - Math.floor(rand() * 10) * 24 * 3600 * 1000) } },
        { upsert: true },
      );
      void res;
    }
  }

  // Recompute denormalized counters from source collections (idempotent repair).
  for (const u of USERS) {
    const uid = users[u.handle];
    const [followers, following, posts, likesReceived] = await Promise.all([
      Follow.countDocuments({ followingId: uid }),
      Follow.countDocuments({ followerId: uid }),
      Post.countDocuments({ authorId: uid, deletedAt: null }),
      Like.countDocuments({}),
    ]);
    void likesReceived;
    await User.updateOne({ _id: uid }, { $set: { followersCount: followers, followingCount: following, postsCount: posts } });
  }
  for (const postId of postIds) {
    const [likes, reposts, replies] = await Promise.all([
      Like.countDocuments({ postId }),
      Repost.countDocuments({ postId }),
      Post.countDocuments({ replyToId: postId, deletedAt: null }),
    ]);
    await Post.updateOne({ _id: postId }, { $set: { likesCount: likes, repostsCount: reposts, repliesCount: replies } });
  }

  // Custom feeds.
  const feedDefs = [
    {
      seedKey: "feed-photography",
      owner: "leo.atmos.test",
      name: "Photography finds",
      description: "Film scans, golden hour, and darkroom diaries.",
      rules: { keywords: ["photography", "film", "golden hour"], keywordMode: "any" as const, includeFollowed: false, minLikes: 0, sort: "new" as const },
    },
    {
      seedKey: "feed-science",
      owner: "priya.atmos.test",
      name: "Science & climate",
      description: "Astronomy, ice cores, and data you can trust.",
      rules: { keywords: ["astronomy", "climate", "saturn"], keywordMode: "any" as const, includeFollowed: true, minLikes: 2, sort: "top" as const },
    },
    {
      seedKey: "feed-mine",
      owner: "maya.atmos.test",
      name: "Maya's mix",
      description: "People I follow, plus anything about design.",
      rules: { keywords: ["design"], keywordMode: "any" as const, includeFollowed: true, minLikes: 0, sort: "new" as const },
    },
  ];
  for (const f of feedDefs) {
    await Feed.updateOne(
      { seedKey: f.seedKey },
      { $setOnInsert: { seedKey: f.seedKey, ownerId: users[f.owner], name: f.name, description: f.description, rules: f.rules } },
      { upsert: true },
    );
  }
  // Feed endorsements (issue #12): plausible like counts so discovery ranking
  // and "top feeds this week" have something to show. Recent likes (last 7
  // days) drive the weekly ranking; older ones only move the all-time count.
  const feedLikeDefs: { feed: string; likers: string[]; recent: number }[] = [
    { feed: "feed-photography", likers: ["maya.atmos.test", "ines.atmos.test", "yuki.atmos.test", "sam.atmos.test", "zoe.atmos.test", "priya.atmos.test"], recent: 4 },
    { feed: "feed-science", likers: ["maya.atmos.test", "aisha.atmos.test", "elsa.atmos.test", "raj.atmos.test"], recent: 2 },
    { feed: "feed-mine", likers: ["leo.atmos.test", "priya.atmos.test", "sam.atmos.test"], recent: 1 },
  ];
  for (const def of feedLikeDefs) {
    const feed = await Feed.findOne({ seedKey: def.feed }).select("_id").lean();
    if (!feed) continue;
    for (let i = 0; i < def.likers.length; i++) {
      const h = def.likers[i];
      const seedKey = `feedlike-${def.feed}-${h}`;
      const createdAt =
        i < def.recent
          ? new Date(now - Math.floor(rand() * 6 * 24 * 3600 * 1000) - 3600 * 1000)
          : new Date(now - (8 + Math.floor(rand() * 20)) * 24 * 3600 * 1000);
      await FeedLike.updateOne(
        { seedKey },
        { $setOnInsert: { seedKey, userId: users[h], feedId: feed._id, createdAt } },
        { upsert: true },
      );
    }
    const count = await FeedLike.countDocuments({ feedId: feed._id });
    await Feed.updateOne({ _id: feed._id }, { $set: { likeCount: count } });
  }

  // Maya pins her own feed by default.
  const mayaFeed = await Feed.findOne({ seedKey: "feed-mine" }).select("_id").lean();
  if (mayaFeed) {
    await User.updateOne(
      { _id: users["maya.atmos.test"] },
      { $addToSet: { pinnedFeedIds: mayaFeed._id } },
    );
  }

  // Starter packs.
  const packDefs = [
    {
      seedKey: "pack-photographers",
      owner: "leo.atmos.test",
      name: "Indie photographers",
      description: "Film shooters and golden-hour chasers worth following.",
      members: ["leo.atmos.test", "ines.atmos.test", "yuki.atmos.test", "maya.atmos.test"],
    },
    {
      seedKey: "pack-builders",
      owner: "sam.atmos.test",
      name: "People building feeds",
      description: "Designers and hackers thinking about algorithmic feeds.",
      members: ["sam.atmos.test", "priya.atmos.test", "maya.atmos.test", "raj.atmos.test", "kenji.atmos.test"],
    },
  ];
  for (const p of packDefs) {
    await StarterPack.updateOne(
      { seedKey: p.seedKey },
      {
        $setOnInsert: {
          seedKey: p.seedKey,
          ownerId: users[p.owner],
          name: p.name,
          description: p.description,
          memberIds: p.members.map((h) => users[h]),
        },
      },
      { upsert: true },
    );
  }

  // Starter-pack endorsements (issue #12): same pattern as feeds.
  const packLikeDefs: { pack: string; likers: string[] }[] = [
    { pack: "pack-photographers", likers: ["maya.atmos.test", "ines.atmos.test", "yuki.atmos.test", "zoe.atmos.test"] },
    { pack: "pack-builders", likers: ["maya.atmos.test", "priya.atmos.test", "raj.atmos.test"] },
  ];
  for (const def of packLikeDefs) {
    const pack = await StarterPack.findOne({ seedKey: def.pack }).select("_id").lean();
    if (!pack) continue;
    for (const h of def.likers) {
      const seedKey = `packlike-${def.pack}-${h}`;
      await StarterPackLike.updateOne(
        { seedKey },
        {
          $setOnInsert: {
            seedKey,
            userId: users[h],
            packId: pack._id,
            createdAt: new Date(now - Math.floor(rand() * 5 * 24 * 3600 * 1000) - 3600 * 1000),
          },
        },
        { upsert: true },
      );
    }
    const count = await StarterPackLike.countDocuments({ packId: pack._id });
    await StarterPack.updateOne({ _id: pack._id }, { $set: { likeCount: count } });
  }

  // Moderation lists (maya has a starter mute list so the effect is visible).
  await ModList.updateOne(
    { seedKey: "modlist-maya-spam" },
    {
      $setOnInsert: {
        seedKey: "modlist-maya-spam",
        ownerId: users["maya.atmos.test"],
        name: "Crypto spam (demo)",
        description: "Demo mute list — accounts here are filtered from Maya's feeds.",
        type: "mute",
        memberIds: [users["marcus.atmos.test"]],
      },
    },
    { upsert: true },
  );
  await User.updateOne(
    { _id: users["maya.atmos.test"] },
    { $addToSet: { mutedIds: users["marcus.atmos.test"] } },
  );

  // A few notifications for maya so the inbox is alive on first load.
  const mayaId = users["maya.atmos.test"];
  const notifDefs = [
    { seedKey: "notif-maya-1", actor: "leo.atmos.test", type: "like" as const, postIdx: 0 },
    { seedKey: "notif-maya-2", actor: "priya.atmos.test", type: "follow" as const, postIdx: -1 },
    { seedKey: "notif-maya-3", actor: "ines.atmos.test", type: "reply" as const, postIdx: 2 },
  ];
  for (const n of notifDefs) {
    await Notification.updateOne(
      { seedKey: n.seedKey },
      {
        $setOnInsert: {
          seedKey: n.seedKey,
          userId: mayaId,
          actorId: users[n.actor],
          type: n.type,
          postId: n.postIdx >= 0 ? postIds[n.postIdx] : null,
          read: false,
          createdAt: new Date(now - Math.floor(rand() * 48) * 3600 * 1000),
        },
      },
      { upsert: true },
    );
  }

  const counts: Record<string, number> = {};
  for (const [label, model] of [
    ["users", User],
    ["posts", Post],
    ["follows", Follow],
    ["likes", Like],
    ["reposts", Repost],
    ["feeds", Feed],
    ["feedLikes", FeedLike],
    ["starterPacks", StarterPack],
    ["starterPackLikes", StarterPackLike],
    ["modLists", ModList],
    ["notifications", Notification],
  ] as const) {
    counts[label] = await (model as unknown as { countDocuments: (f: Record<string, unknown>) => Promise<number> }).countDocuments({});
  }

  console.log("Seed complete (idempotent — safe to re-run).");
  console.log("Counts:", JSON.stringify(counts, null, 2));
  console.log(`Demo password for all seeded accounts: ${DEMO_PASSWORD}`);
  console.log("Demo accounts: maya@atmos.test (Maya Chen), leo@atmos.test (Leo Park), priya@atmos.test (Priya Nair)");

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Seed failed:", err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
