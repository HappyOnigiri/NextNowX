## nnx task group update

Update a task group's name or color

```
nnx task group update GROUP_ID [flags]
```

### Examples

```
nnx task group update G-1 --name Payments --color '#A1B2C3'
```

### Options

```
      --color string   color in #rrggbb format (use --color= to restore the default)
  -h, --help           help for update
      --name string    new name for the task group
```

### Options inherited from parent commands

```
      --config string           YAML configuration path (env: NNX_CONFIG)
      --db string               SQLite database path (env: NNX_DB)
      --github-fixture string   GitHub fixture JSON path, or demo
      --json                    output JSON
```

### SEE ALSO

* [nnx task group](nnx_task_group.md)	 - Manage task groups in a feature

