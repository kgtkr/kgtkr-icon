{
  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixpkgs-unstable";
    flake-parts.url = "github:hercules-ci/flake-parts";
    dream2nix.url = "github:nix-community/dream2nix";
    dream2nix.inputs.nixpkgs.follows = "nixpkgs";
  };

  outputs =
    inputs@{ flake-parts, ... }:
    flake-parts.lib.mkFlake { inherit inputs; } {
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
        "x86_64-darwin"
      ];
      perSystem =
        {
          pkgs,
          ...
        }:
        let
          lib = pkgs.lib;
          nodejs = pkgs.nodejs_24;
          mkPlayground =
            {
              name,
              basePath,
              spaFallback ? false,
            }:
            inputs.dream2nix.lib.evalModules {
              packageSets.nixpkgs = pkgs;
              modules = [
                inputs.dream2nix.modules.dream2nix.nodejs-package-lock-v3
                inputs.dream2nix.modules.dream2nix.nodejs-granular-v3
                {
                  inherit name;
                  version = "1.0.0";
                  mkDerivation = {
                    src = ./.;
                    preInstallPhases = lib.mkForce [ ];
                    installPhase = ''
                      runHook preInstall

                      mkdir -p $out
                      cp -a dist/. $out/
                      ${lib.optionalString spaFallback "cp $out/index.html $out/404.html"}

                      runHook postInstall
                    '';
                  };
                  env = {
                    VITE_BASE_PATH = basePath;
                  };
                  deps =
                    { nixpkgs, ... }:
                    {
                      inherit (nixpkgs) fetchFromGitHub stdenv;
                      inherit nodejs;
                    };
                  nodejs-package-lock-v3 = {
                    packageLockFile = ./package-lock.json;
                  };
                }
              ];
            };

          playground = mkPlayground {
            name = "kgtkr-icon-playground";
            basePath = "/";
            spaFallback = false;
          };

          playgroundForPages = mkPlayground {
            name = "kgtkr-icon-playground-for-pages";
            basePath = "/kgtkr-icon/";
            spaFallback = true;
          };

          icon =
            pkgs.runCommand "kgtkr-icon.png"
              {
                nativeBuildInputs = [
                  nodejs
                  pkgs.chromium
                ];
              }
              ''
                export HOME="$TMPDIR"
                export XDG_CONFIG_HOME="$TMPDIR/.config"
                export XDG_CACHE_HOME="$TMPDIR/.cache"
                export FONTCONFIG_FILE="${pkgs.makeFontsConf { fontDirectories = [ ]; }}"
                export CHROMIUM_PATH="${pkgs.chromium}/bin/chromium"
                mkdir -p "$XDG_CONFIG_HOME" "$XDG_CACHE_HOME"

                node ${./scripts/render-icon.mjs} ${playground} "$out"
              '';
        in
        {
          packages = {
            inherit icon playground;
            playground-for-pages = playgroundForPages;
            default = icon;
          };

          devShells.default = pkgs.mkShell {
            buildInputs = [
              nodejs
            ]
            ++ lib.optionals pkgs.stdenv.hostPlatform.isLinux [
              pkgs.chromium
            ];
            shellHook = ''
              export PATH="$PWD/node_modules/.bin:$PATH"
              ${lib.optionalString pkgs.stdenv.hostPlatform.isLinux ''export CHROMIUM_PATH="${pkgs.chromium}/bin/chromium"''}
            '';
          };
          formatter = pkgs.nixfmt-tree;
        };
    };
}
