import bcrypt from 'bcryptjs'
import * as Y from 'yjs'
import { db, initial, createDocument } from '../src/index.ts'
const url = new URL(process.env.DATABASE_URL!)
if (
  process.env.NODE_ENV !== 'development' ||
  process.env.ALLOW_DEMO_SEED !== 'true' ||
  !['127.0.0.1', 'localhost', 'db'].includes(url.hostname)
)
  throw new Error('Seed only permitted on a local development database with ALLOW_DEMO_SEED=true.')
const people = ['Maya Kapoor', 'Noah Chen', 'Ava Patel']
const passwordHash = await bcrypt.hash('WriteTogether!42', 12)
const users = []
for (const [i, kind] of ['owner', 'editor', 'viewer'].entries()) {
  const email = kind + '@syncdocs.test'
  const u = await db.user.upsert({
    where: { email },
    update: {},
    create: { email, name: people[i], passwordHash },
  })
  if (!(await bcrypt.compare('WriteTogether!42', u.passwordHash)))
    throw new Error('Demo email already in use')
  users.push(u)
}
const [owner, editor, viewer] = users
const samples = [
  [
    'Field notes · Kyoto',
    'A slower way to travel',
    'Start the morning on the eastern bank of the Kamo River. Follow the path north before the city wakes, with time for a coffee and a few sketches.',
    'Places to revisit',
    'The small print shop near the bridge, the moss garden after rain, and the book stalls along the canal.',
  ],
  [
    'Studio handbook',
    'How we work',
    'Keep decisions in writing. Share early drafts so teammates can ask questions while changes are easy.',
    'Weekly rhythm',
    'Mondays are for planning. On Fridays, each project gets a short demo.',
  ],
  [
    'Research synthesis',
    'Reader interviews',
    'People want to pick up a draft from any device, including on a train with intermittent service.',
    'Next steps',
    'Test recovery with a larger document and compare two browser profiles.',
  ],
  [
    'Design critique',
    'Feedback prompts',
    'What do you notice first? Which action feels unclear?',
    'Before we meet',
    'Bring a rough sketch and one question.',
  ],
  [
    'Product launch brief',
    'Make space for ideas',
    'Our launch should show how a small team can shape a first draft together, even when they are working miles apart.',
    'The story',
    'Follow one idea from a rough outline to a finished piece. Show how a writer leaves a question, an editor responds, and both can return to an earlier draft.',
    'What we need',
    'A short product film, a set of launch notes, and a walkthrough of offline editing.',
  ],
]
for (const [i, [title, ...lines]] of samples.entries()) {
  const ownerId = i === 2 ? editor.id : owner.id
  if (await db.document.findFirst({ where: { ownerId, title } })) continue
  const bytes = initial(lines.map((line, j) => [j % 2 ? 'paragraph' : 'heading', line]))
  const doc = await createDocument(ownerId, title, bytes)
  const documentId = doc.id
  if (i === 2 || i === 4) {
    await db.member.createMany({
      data: [
        { documentId, userId: i === 2 ? owner.id : editor.id, role: 'EDITOR' },
        { documentId, userId: viewer.id, role: 'VIEWER' },
      ],
    })
    await db.favorite.create({ data: { userId: owner.id, documentId } })
    const y = new Y.Doc()
    Y.applyUpdate(y, bytes)
    const para = y.getXmlFragment('default').get(1) as Y.XmlElement
    const node = para.get(0) as Y.XmlText
    const at = (n: number) =>
      Buffer.from(Y.encodeRelativePosition(Y.createRelativePositionFromTypeIndex(node, n))).toString(
        'base64',
      )
    const quote = lines[1].split(' ').slice(0, 5).join(' ')
    await db.comment.create({
      data: {
        documentId,
        authorId: editor.id,
        content: 'Could we open the demo with this idea?',
        generation: 1,
        quote,
        startAnchor: at(0),
        endAnchor: at(quote.length),
      },
    })
    y.destroy()
  }
  await db.version.create({
    data: {
      documentId,
      generation: 1,
      createdBy: ownerId,
      versionName: 'First draft',
      binarySnapshot: bytes,
    },
  })
}
await db.$disconnect()
console.log('Local example workspace ready.')
