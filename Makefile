.PHONY: app dev stop restart test audit-selftest audit draft render samples push pull sync

# App (http://127.0.0.1:5317), production build: smooth preview; studio/src edits rebuild (~2 s) and offer a reload.
app:
	cd app && npm start

# Dev mode for working on the app itself: HMR, and the API restarts itself when server code changes.
dev:
	cd app && npm run dev

# Stop the app wherever it runs (another terminal too): frees the API (5316) and UI (5317) ports.
stop:
	-fuser -k 5316/tcp 5317/tcp

restart: stop
	@sleep 1
	$(MAKE) app

test:
	uv run --with pytest --with pillow python -m pytest tools/tests -q
	cd studio && npx tsc --noEmit
	cd app && npm test && npx tsc --noEmit

audit-selftest:
	node app/server/audit-run.selftest.ts

# One pass for a new draft or an edit. Voice synthesis reuses per-scene audio.
draft:
	VieNeu-TTS/.venv/bin/python tools/prepare.py "$(P)" --brief
	python3 tools/audit.py "$(P)" --review

audit:
	python3 tools/audit.py $(P)

# CLI render with the app's audio peak limiter: next free reel-vN. make render P=projects/<slug>
render:
	node tools/render.mjs $(P)

# Effects gallery clips (samples/, gitignored). make samples ARGS="--force" or ARGS="--only transition/cube"
samples:
	node tools/samples.mjs $(ARGS)

# Google Drive media sync (tools/sync.sh). Preview first with: make push ARGS=--dry-run
push:
	tools/sync.sh push $(ARGS)

pull:
	tools/sync.sh pull $(ARGS)

# Pull what is new on Drive, then push local changes
sync: pull push
