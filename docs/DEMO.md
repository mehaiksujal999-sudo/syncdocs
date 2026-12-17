# A five-minute walkthrough

After running the local seed, open [the login page](http://localhost:5173/login) in a normal profile, a private window and a second browser. Private windows of the same browser may share a session.

| Role on Product launch brief | Email | Local password |
|---|---|---|
| Owner · Maya | owner@syncdocs.test | WriteTogether!42 |
| Editor · Noah | editor@syncdocs.test | WriteTogether!42 |
| Viewer · Ava | viewer@syncdocs.test | WriteTogether!42 |

1. **Start with the problem.** Open Product launch brief in all three profiles. Explain that everyone sees a shared draft while each user has separate credentials and permissions. Click the bottom status to open Collaboration Insights.
2. **Edit together.** Place cursors in different paragraphs. Type in both profiles, then insert words in the same sentence. Show presence, selections, word count and undo. Ask the viewer to try typing.
3. **Demonstrate disconnection.** In the editor profile with the document already open, use browser DevTools → Network → Offline. Wait for Offline. Type a distinctive phrase and pause for Saved locally. Edit another paragraph as the owner. Set the editor back to No throttling. The document should contain both edits. Some browsers keep an existing socket open in network simulation. Confirm the status before presenting.
4. **Discuss a selection.** Highlight a phrase, open Comments, and add a comment. Reply as the editor. Insert text before the quote and click the quote. Resolve and reopen. Allow a few seconds for sidebar polling.
5. **Prove recovery.** Save a named version as owner, wait for sync, and make a disposable edit. Open the earlier checkpoint, preview it, then restore. Show the generation increase and Before restore entry. The active document changes for everyone.
6. **Prove authorization.** Change the editor to Viewer under Share and watch editing become unavailable. Change it back. For a new document, create an invitation for an existing email and open its link in that account. A normal copied document link cannot grant access.
7. **Finish with evidence.** Show the versioned endpoints, database diagram and test report. Explain why an edit can be present in the journal before the main snapshot is compacted. Avoid showing cookies, real tokens or a private .env in a recording.

For PDF, open More options → Print / Save PDF and choose Save as PDF in your browser. For an interview, practice the sequence with a disposable document first. The launch brief is real development data and changes persist.
