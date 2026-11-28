{
  description = "Lifesum weekly CSV exporter";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" "x86_64-darwin" "aarch64-darwin" ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      packages = forAllSystems (pkgs: {
        default = pkgs.writeShellScriptBin "lifesum-export" ''
          exec ${pkgs.lib.getExe pkgs.bun} ${./export.ts} "$@"
        '';
      });

      nixosModules.default = { config, lib, pkgs, ... }:
        let cfg = config.services.lifesum-export;
        in
        {
          options.services.lifesum-export = {
            enable = lib.mkEnableOption "Lifesum weekly CSV export";

            package = lib.mkOption {
              type = lib.types.package;
              default = self.packages.${pkgs.stdenv.hostPlatform.system}.default;
              description = "The lifesum-export package to use.";
            };

            environmentFile = lib.mkOption {
              type = lib.types.path;
              example = "/etc/lifesum-export/.env";
              description = ''
                File with LIFESUM_EMAIL and LIFESUM_PASSWORD (and optionally
                LIFESUM_OUT_DIR, LIFESUM_START_DATE). Kept out of the Nix store.
              '';
            };

            user = lib.mkOption {
              type = lib.types.nullOr lib.types.str;
              default = null;
              example = "syncthing";
              description = ''
                User to run as. If null, a dynamic user is used and exports go
                to /var/lib/lifesum-export unless LIFESUM_OUT_DIR is set.
              '';
            };

            startAt = lib.mkOption {
              type = lib.types.str;
              default = "Mon 06:00";
              description = "When to run, in systemd OnCalendar format.";
            };
          };

          config = lib.mkIf cfg.enable {
            systemd.services.lifesum-export = {
              description = "Export Lifesum food diary as weekly CSVs";
              after = [ "network-online.target" ];
              wants = [ "network-online.target" ];
              inherit (cfg) startAt;
              serviceConfig = {
                Type = "oneshot";
                ExecStart = lib.getExe cfg.package;
                EnvironmentFile = cfg.environmentFile;
                StateDirectory = "lifesum-export";
                WorkingDirectory = "/var/lib/lifesum-export";
              } // (if cfg.user == null
                then { DynamicUser = true; }
                else { User = cfg.user; });
            };
            systemd.timers.lifesum-export.timerConfig.Persistent = true;
          };
        };
    };
}
