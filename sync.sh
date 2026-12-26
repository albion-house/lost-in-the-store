#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
state="${SYNC_STATE:-${XDG_STATE_HOME:-$HOME/.local/state}/lost-in-the-store/sitesync}"
adapters="$state/adapters.json"
case "${1:-check}" in
  check) exec sitesync check . ;;
  setup)
    mkdir -p "$state"
    node --input-type=module - "$adapters" "$(command -v sitesync-chatgpt)" "${2:?provide the existing Site title}" <<'JS'
import fs from 'node:fs'
const [file, program, title] = process.argv.slice(2)
const {project_id} = JSON.parse(fs.readFileSync('site/.openai/hosting.json'))
const chatgpt = {
  program: fs.realpathSync(program),
  env: {SITESYNC_CHATGPT_PROJECT_ID: project_id, SITESYNC_CHATGPT_TITLE: title},
  tools: {
    read: ['list_sites','list_site_versions','get_environment_variables','get_deployment_status','read_database_table_rows'],
    write: ['package_site','update_environment_variables','save_site_version','deploy_site_version','save_version_and_deploy_private']
  }
}
fs.writeFileSync(file,JSON.stringify({v:1,adapters:{chatgpt}}),{mode:0o600})
JS
    ;;
  plan)
    npm run build
    mkdir -p "$state/dist/chatgpt/.openai" "$state/dist/chatgpt/dist/server"
    cp site/.openai/hosting.json "$state/dist/chatgpt/.openai/"
    cp site/dist/server/index.js "$state/dist/chatgpt/dist/server/"
    exec sitesync plan . --copy chatgpt --adapters "$adapters" --state "$state"
    ;;
  apply) exec sitesync apply . "$state/plan.json" --adapters "$adapters" --state "$state" ;;
  *) exit 2 ;;
esac
