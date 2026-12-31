pipeline {
  agent any
  environment {
    PATH = "${env.HOME}/.nvm/versions/node/v20.20.0/bin:${env.PATH}"
    VERCEL_ORG_ID = credentials('smarthire-vercel-org')
    VERCEL_PROJECT_ID = credentials('smarthire-vercel-project')
  }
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
        withCredentials([string(credentialsId: 'smarthire-vercel-token', variable: 'VERCEL_TOKEN')]) {
          sh '''
            set +x
            npx --yes vercel@51.8.0 deploy --prod --yes --token="$VERCEL_TOKEN"
          '''
        }
      }
    }
  }
}
