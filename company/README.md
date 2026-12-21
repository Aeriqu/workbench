# Company packages

Clone company-specific config and tool repos into `company/<group>/`, with one git repo per company. Git ignores every directory under `company/` except this file.

Each company repo uses the same layout as the root repo. Every `<tool>/home/` directory is stowed into `$HOME` under `PROFILE=work`.
