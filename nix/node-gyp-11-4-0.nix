{
  buildNpmPackage,
  fetchFromGitHub,
  importNpmLock,
  nodejs,
  lib,
}:

let
  node-gyp-11_4_0 = buildNpmPackage rec {
    pname = "node-gyp";
    version = "11.4.0";

    src = fetchFromGitHub {
      owner = "nodejs";
      repo = "node-gyp";
      rev = "refs/tags/v${version}";
      hash = "sha256-VtomUV+0kTp34IuS0D0dR4ZMWpk4Ptpk1CBP8rdW2a4=";
    };

    postPatch = ''
      cp ${./node-gyp-11-4-0-package.json} package.json
      cp ${./node-gyp-11-4-0-package-lock.json} package-lock.json
      cp ${../scripts/tar-build-compat.cjs} lib/hebri-tar-compat.cjs
      substituteInPlace lib/install.js \
        --replace-fail "require('tar')" "require('./hebri-tar-compat.cjs')"
    '';

    # Like the main workspace, use the lockfile's per-package integrity hashes.
    # Keeping a second cache hash made security updates to this tree easy to miss.
    npmDeps = importNpmLock {
      package = lib.importJSON ./node-gyp-11-4-0-package.json;
      packageLock = lib.importJSON ./node-gyp-11-4-0-package-lock.json;
    };
    npmConfigHook = importNpmLock.npmConfigHook;

    dontNpmBuild = true;

    makeWrapperArgs = [ "--set npm_config_nodedir ${nodejs}" ];

    meta = {
      description = "Node.js native addon build tool";
      homepage = "https://github.com/nodejs/node-gyp";
      license = lib.licenses.mit;
      mainProgram = "node-gyp";
    };
  };
in
node-gyp-11_4_0
