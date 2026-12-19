## nnx project move

Move a project before or after another project

### Synopsis

Move a project before or after another project.

The order is shared with the WebUI sidebar and decides the order of nnx project.
Archived projects cannot be moved or used as the reference.

```
nnx project move PROJECT_ID (--before PROJECT_ID | --after PROJECT_ID) [flags]
```

### Examples

```
nnx project move P-2 --before P-1
nnx project move P-2 --after P-3
```

### Options

```
      --after string    project ID to place the project after
      --before string   project ID to place the project before
  -h, --help            help for move
```

### Options inherited from parent commands

```
      --config string           YAML configuration path (env: NNX_CONFIG)
      --db string               SQLite database path (env: NNX_DB)
      --github-fixture string   GitHub fixture JSON path, or demo
      --json                    output JSON
```

### SEE ALSO

* [nnx project](nnx_project.md)	 - List projects or show one by ID

