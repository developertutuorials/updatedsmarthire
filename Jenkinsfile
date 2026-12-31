pipeline {
  agent any
  options {
    disableConcurrentBuilds()
    timeout(time: 20, unit: 'MINUTES')
  }
  triggers { pollSCM('H/5 * * * *') }
  stages {
    stage('Install and verify') {
      steps {
        sh '''
          npm ci --no-audit --no-fund
          node --test tests/*.test.js
          for file in server/*.js; do node --check "$file"; done
          npm run build
        '''
      }
    }
    stage('Deploy tested commit') {
      when { expression { env.GIT_BRANCH == 'origin/main' || env.GIT_BRANCH == 'main' } }
      steps {
        withCredentials([string(credentialsId: 'smarthire-render-hook', variable: 'RENDER_HOOK')]) {
          sh '''
            set +x
            node --input-type=module <<'JS'
            const url = new URL(process.env.RENDER_HOOK);
            if (url.origin !== "https://api.render.com" || !/^[a-f0-9]{40}$/.test(process.env.GIT_COMMIT)) {
              throw new Error("Invalid deployment configuration");
            }
            url.searchParams.set("ref", process.env.GIT_COMMIT);
            const response = await fetch(url, { method: "POST", redirect: "error", signal: AbortSignal.timeout(30000) });
            if (!response.ok) throw new Error("Render returned HTTP " + response.status);
            console.log("Render accepted the deployment request.");
JS
          '''
        }
      }
    }
  }
}
