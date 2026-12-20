build-ApiFunction:
	mkdir -p "$(ARTIFACTS_DIR)/src/public"
	cp -R src/. "$(ARTIFACTS_DIR)/src/"
	cp dev/index.html dev/care.css dev/winter-nav.png "$(ARTIFACTS_DIR)/src/public/"
	npm exec --prefix dev -- esbuild dev/app.jsx --bundle --minify --jsx=automatic --outfile="$(ARTIFACTS_DIR)/src/public/app.js"
