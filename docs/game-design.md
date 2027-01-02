# What makes a good game

Read this before you decide what a game or a bigger change will be.
[making-games.md](making-games.md) then says how to build it: controls, layout, saves, tests, phones.

This is advice, not rules: break a point when the game is better for it. What the owner asked for
always wins. A point that names a game comes from what Eero asked to change after playing; that version's
`request` in its `game.json` has the words. The other points are common game-making advice, not yet
tested here; sources are at the end.

## The short version

1. One thing the player does over and over must be fun by itself. Build that first.
2. The player always knows what to do now, what just happened, and why they failed.
3. A loss is the player's own mistake, and the next try is one tap away.
4. The fun way to play is also the way that wins.
5. Something new comes along before the old gets dull.
6. Cut what does not help these. A small finished game beats a big half-done one.

## Before you build: five lines

Write these on the issue. If one is hard to write, the idea is not ready.

- **The player does:** one verb and one object ("swing from house to house").
- **It is fun because:** the feeling you are after, one or two at most: speed, tension, skill,
  laughing together, calm, curiosity, building something. Every later choice serves it.
- **It is hard because:** what pulls two ways. A good choice costs something: the risky line is
  faster, the big hit is slower. With one obvious best answer there is no choice.
- **A round is:** how it starts, how long it lasts, how it ends.
- **They play again because:** a record to beat, the next level, the story, a friend's revenge.

"Semmonen peli kuin X" asks for what makes X fun, not a list of its parts. Work out why people
like X, build that, and give it our own characters, names and places.

For an open request ("keksi joku hauska"), write down at least five ideas and drop the first one
that comes to mind if the shelf already has its like. Pick the one whose five lines are clearest.

## The core: what the hands do

- **Get the core playable first, with plain shapes.** Play it for a few minutes. If it is dull
  without levels, points and pictures, those will not save it. Change the core.
- **Fun comes before realism.** Raketti v3: real distances and fuel made the game "liian vaikea ja
  hidastempoinen". Smaller planets, more fuel and simpler steering made short trips. Keep the part
  of the real thing people dream about and drop the rest.
- **Easy to start, long to master.** One or two controls whose timing, order and combinations give
  room to improve. Voimistelu v7: "lemppari pelini", from a player at level 20 asking for more.
- **Do not take the skill away to fix a game that is not fun.** Vuoristorata v5 let the train drive
  itself, and v6 had to bring back the throttle, brake and speed limits. Make the skill more fun or
  easier to learn.
- **Points teach the player how to play.** Whatever scores is what people do, so score the fun and
  skilful way. Yöajo v4: nothing rewarded the high beams and a dangerous overtake gave points, so
  one was ignored and the other paid off. Look for the dullest way to win and close it.
- **Let a script play the lazy and the greedy way before you draw anything.** Mäyräpappa kalassa v1: holding the reel
  down all the time earned as much as reeling with care, and a lure left lying on the bottom three quarters of it. The
  rules stood alone in `saannot.js`, so 60 rounds of each way of playing took seconds and showed which number to change.
- **"Like that old game" means its mechanics, so read its rules before you choose yours.** Mäyräpappa kalassa v1 was first
  built from descriptions and screenshots, and cast, bite and losing a fish all worked differently. The 2001 program was
  in the Web Archive: decompiled and only read (never run, no code copied), it gave the real rules in an hour.
- **Aim while moving: a second stick, not a button that steps.** Lumikola v6: Eero wanted the snow blower's pipe turned
  steplessly while driving. The stick points where the snow flies on the screen, its bright half shows what is allowed.
- **An optional job pays on the round's bill, not at once.** Lumikola v5: brushing a car takes seconds, so paid
  at once, "brush, start again" would have earned more than clearing the yard.
- **A new machine brings its own way to win, and its own idea of done.** Lumikola v7's plough truck throws snow to one side, farther
  the faster it goes, and clears a whole lane in one pass, as a real one does (Eero's catch: the first blade was narrower than its lane). So big a machine cannot pick at crumbs, so a road is
  clean at 92 %, a yard at 98.5 %; the last few per cent had taken a test driver five times as long as the rest. A road is long
  (10 times the first try, on Eero's word): about a kilometre, two to six minutes. Only the rows near the truck are counted and drawn, and
  only changed snow is saved, so the length costs the phone nothing (`AROUND`, `drift()` and `write()` in `games/lumikola/v7/`).
- **A long job needs things that happen on the way.** The same roads, on Eero's second try: two crossing roads (four were too many) that count as part of the
  job (a test holds that none can be finished without them), cars on every road, and one road a single lane wide.
- **One walking job, and a close-up for each job of the hands.** Kotipuuhat v1: vacuuming and mopping are done by walking,
  while beating a rug, folding, wiping and the dishwasher each open a picture of their own beside the thing, with one
  gesture that looks like the real one. The game stands still meanwhile, so nothing is lost by taking one's time.
- **A tool never does another tool's job, not even in two passes.** Kotipuuhat v2: the mop turned crumbs into stains and
  then took the stains, so Eero never needed the vacuum. A small cost (a star, a warning shown once) does not close such
  a way round. Test each tool alone over everything, twice, and see that the other tool's work is still there.
- **A hold that is worth more the longer it lasts needs a thing that ends it.** Dumplingjahti v1: a long whine beats many
  short ones, and Mum's nerves or a cross turn (shown by "!" first) lose it whole. Simulated, holding all the time and quick
  tapping both win nothing. Keep the sign that says "let go" clear of what the hold itself draws: the whine's bubble hid Mum's phone.
- **Give a control its full range.** Minigolf v3: a really soft putt could not be hit at all.

## The first 30 seconds

- **Playing within a few seconds of the first tap.** No long intro, no page of rules.
- **Teach by doing, one thing at a time.** The first spot is safe and has one obvious thing to do;
  let the player do it, then add the next. Any hint is one short line, shown when it is needed and
  gone once it is done. People do not read.
- **Use what people already know.** A red thing hurts, a coin is good, a door opens.
- **Show the best of the game early.** Do not save the fun for level 5: most never get there.
- **Always say where to go or what to do next.** Seittisankari v2 added an arrow to the goal.
  Guidance must also work after a mistake: Raketti v5 kept saying "odota" to a player flying the
  wrong way. "Run to the white circle" needs an arrow to it too (Myrskysaari v13).
  An arrow needs one line saying what it points at: in Alkulima's preview a bare one stood for over a minute
  before the thing was picked up.
  The place to work must show before the first move: Lumikola v1's path lay unseen under even snow until
  orange markers stood along its edges.

## Feel: every action gets an answer

- **Match the answer to the size of the event.** A small act gets a small sound and movement; a big
  hit gets a flash, bits flying, a brief freeze of a few hundredths of a second and a slight shake.
  If everything is big, nothing is. Quiet sounds only (#337), and in first person never move
  the view.
- **Every finishing action has a payoff one can see**, an animation of its own, already in the first
  version. Test where the pieces come to rest.
- **Give movement weight.** Bend before a jump, squash on landing, ease in and out, let hair or a
  scarf follow after. A sped-up walk does not look like running; a run is its own animation (#717).
- **Forgive quietly.** Let a jump count just after the edge, and remember a tap that came just before
  landing. Lattia on laavaa v2: a jump that falls slightly short grabs the edge and climbs.
- **The effect never hides the game.** After adding any, check the player still sees the character,
  the danger and the goal. A marker made to be seen from afar thins out up close: Myrskysaari's crown
  beam filled the screen of the one who reached it.
- **Being hurt tells from where.** A red flash alone leaves the player turning about; Myrskysaari v13
  draws a short arc on the side the hit came from.

## Hard in the right way

- **Aim for "almost!".** The player should fail sometimes, see how close it was, and know what to do
  differently. Say the reason in a word or two: Shakki v2 shows which piece forbids the move.
- **You are a poor judge of difficulty.** You know the code, and a script has perfect timing. Eero's
  corrections went both ways: too easy (Kaaosrata v7 and again v8, Lentopallo v3, Tikanheitto v7)
  and too hard (Areena v2, Lattia on laavaa v2, Kiekkoammunta v2). Tell him which you are unsure of,
  and keep the numbers that set difficulty together in one place so they are quick to change.
- **Let it go up and down.** Harder, harder, a breather, then a peak. A steady climb tires.
- **Give a choice instead of one middle level.** The throwing events (#581) offer an easy, a normal
  and a super implement before each throw: super goes furthest but punishes a poor throw.
- **Do not show the answer.** Frisbeegolf v3 draws only the first third of the flight, because the
  whole line made it too easy. Pilkki v2 hides the fish, and v3 makes the rod's tip twitch instead:
  a hint the player reads is more fun than a marker.
- **Luck may change the round, but not decide it.** Vary wind, course and order. The better player
  still usually wins, and a random event is seen in time to react.

## Tempo

- **Cut waiting and repeating.** Korkeushyppy v13: passing ten heights one by one was too slow.
  Raketti v2: speed up the long flight. Mäkihyppy v9: the competition was halved. Time a round and
  ask what the player does in every ten seconds of it.
- **Rewards at the right moment.** Mäkihyppy v2: a podium after almost every jump meant nothing; now
  it comes once, at the end, and stays until the player leaves.
- **Anything seen every round is short or can be skipped.**

## Reasons to come back

- **A next step in sight:** the next level, a star not yet won, a record just out of reach.
- **New things change how you play.** A level with a new obstacle, tool or place beats the same level
  with bigger numbers. Introduce it alone, then mix it with the old ones.
- **Never make it a chore.** No daily duties, no paid waiting, no guilt for being away.

## With friends

- **The best moments are between people:** shoving, bluffing, rescuing, a close finish. Give players
  something to do to each other, not just scores side by side.
- **Anyone can join in at once,** a child and a grandparent too, and the loser is quickly back in
  play: short rounds, no long sitting out.
- **Something to watch or do while waiting** for one's own turn.

## Story, world and looks

- **Tell it through play and pictures.** A line or two at a time, and always skippable. A character
  who wants something is enough to start a story.
- **Earn the story.** Seittisankari got its campaign in v5, once swinging was already "tosi hyvä".
  In Unohdetut chapters were added faster than anyone reached them, and Eero stopped them: polish
  what people play before you add to its far end.
- **One look, held to.** Few colours, one style, the brightest contrast on what matters: the player,
  the danger, the goal. A plain drawing that fits beats a fancy one that does not. Hiihto v9: the
  first 3D version looked worse than the flat one.
- **"More realistic" is first about how things behave.** Huojuva torni v1: photo-like brick and glass went too far, and
  Eero asked for it back "piirretympään suuntaan". Real balance with flat, warm, outlined drawing was right.
- **Something of its own.** One detail people tell a friend about: a silly character, a Finnish
  place, an odd rule.

## The order of work

1. The five lines, and a look at the two closest games on the shelf.
2. The core with plain shapes. Unsure of the feel or the controls? Let Eero try it now, on his phone.
3. One round from start to end, finished: menu, play, end, again, sound.
4. Only then more levels, opponents and extras.
5. Play it whole, cut what drags, polish the first 30 seconds last, when you know the game.

Change one thing at a time when you tune, and change it a lot: double or halve it, see which way is
better, then narrow. When Eero says something feels wrong, trust the feeling and look for the
cause yourself; the fix he names may be one of several. If you see a better one, suggest it. What he
has chosen stays chosen.

## Ask yourself before you hand it over

Play three rounds in a row, then answer honestly. A "no" is work left, not a note for later.

- Playing as a newcomer with only the screen to go by: can every marker be used or is it explained, does an
  open way look open, and does a shut one show why?
- Did I want the third round, or did I only play it to finish the check?
- Would someone who never saw the issue know what to do in ten seconds, with no text?
- When I lost, did I know why?
- Did I choose something, or only do what I was told?
- What was the dullest moment? Can it go?
- What was the best moment? Can it come sooner and more often?
- Does the laziest way to play lose to playing well?

You cannot feel fun through a script. Say so when you hand over, name the one thing you are least
sure of, and ask the owner to try that. Astra can judge a film
([how](making-games.md#having-astra-watch-a-film-of-the-game)), but a person playing knows best.

## Mistakes agents make here

- Many features, none of them fun yet. Take some out.
- Rules explained in a text box because the game does not show them.
- Difficulty set by a script's play, or left at the first guess.
- More levels that differ only in numbers.
- "Tests pass" taken for "it is good". Tests show that it works.
- Everything asked for is there, but nobody played a whole round in a row.

## Keep this alive

Before each pull request is ready, update the guides as [lessons.md](lessons.md) says. A lesson
about what is fun becomes a line here, with the game and version, or replaces the general point it
proves or disproves. Keep this file short enough to read whole.

## Sources

- Maddy Thorson, [Celeste & Forgiveness](https://maddymakesgames.com/articles/celeste_and_forgiveness/):
  late jumps, early taps, edges that help.
- George Fan, "How I Got My Mom to Play Through Plants vs. Zombies"
  ([notes](https://notes.hamatti.org/sources/talks/how-i-got-my-mom-to-play-through-plants-vs.-zombies)):
  teaching inside the game.
- Mark Rosewater, [Twenty Years, Twenty Lessons](https://magic.wizards.com/en/news/making-magic/twenty-years-twenty-lessons-part-1-2016-05-30):
  the fun way should be the winning way; players find problems better than they solve them.
- Talks to look up: Martin Jonasson and Petri Purho, "Juice it or lose it"; Jan Willem Nijman, "The
  art of screenshake".
