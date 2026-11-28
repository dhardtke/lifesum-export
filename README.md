# lifesum-export

Downloads your Lifesum food diary as one CSV per completed ISO week (`YYYY-WW.csv`).
Weeks that already exist are skipped. No dependencies, just [Bun](https://bun.sh).

## Configuration

Copy `.env.example` to `.env` and fill it in:

| Variable             | Required | Default      |
|----------------------|----------|--------------|
| `LIFESUM_EMAIL`      | yes      |              |
| `LIFESUM_PASSWORD`   | yes      |              |
| `LIFESUM_OUT_DIR`    | no       | `./exports`  |
| `LIFESUM_START_DATE` | no       | `2022-05-23` (must be a Monday) |

## Run manually

```sh
bun export.ts
# or, with Nix:
nix run github:dhardtke/lifesum-export
```

## NixOS

```nix
# flake.nix
inputs.lifesum-export.url = "github:dhardtke/lifesum-export";

# configuration (pass inputs via specialArgs)
imports = [ inputs.lifesum-export.nixosModules.default ];

services.lifesum-export = {
  enable = true;
  environmentFile = "/etc/lifesum-export/.env"; # chmod 600
  user = "syncthing";        # optional; default is a dynamic user
  # startAt = "Mon 06:00";   # optional
};
```

Trigger a run immediately with `systemctl start lifesum-export`.
