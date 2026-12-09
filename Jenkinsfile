pipeline {
    agent {
        node {
            label 'linux-docker'
            customWorkspace '/mnt/sonar-data/jenkins-workspaces/NMIT-Colloquium-CI-CD'
        }
    }

    tools {
        nodejs 'NodeJS-22'
    }

    options {
        timestamps()
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
    }

    parameters {
        string(name: 'DOCKERHUB_NAMESPACE', defaultValue: '', description: 'Optional Docker Hub username or organization override; otherwise uses the dockerhub-credentials username.')
        string(name: 'BACKEND_PUBLIC_URL', defaultValue: '', description: 'Browser-reachable API base URL, e.g. https://api.example.edu or http://EC2_PUBLIC_DNS:8000. No trailing slash.')
        string(name: 'SONAR_PROJECT_KEY', defaultValue: 'nmit-colloquium-ai', description: 'SonarQube project key.')
        string(name: 'TRIVY_SEVERITY', defaultValue: 'CRITICAL,HIGH', description: 'Comma-separated Trivy severities that fail the build.')
        string(name: 'TRIVY_EXIT_CODE', defaultValue: '1', description: 'Must remain 1 to fail the build when policy vulnerabilities are found.')

        string(name: 'TEST_MONGODB_DATABASE', defaultValue: 'Colloquium_ai_CI', description: 'In-memory MongoMock database name for isolated CI tests; must end in _CI or _test.')
        string(name: 'TEST_QDRANT_URL', defaultValue: 'http://127.0.0.1:6333', description: 'Qdrant endpoint for isolated CI data; defaults to the Jenkins host Qdrant service.')
        string(name: 'TEST_QDRANT_COLLECTION', defaultValue: 'colloquium_chunks_ci', description: 'Dedicated Qdrant collection for CI tests.')
        string(name: 'TEST_OLLAMA_BASE_URL', defaultValue: 'http://127.0.0.1:11434', description: 'Ollama endpoint with the configured models available; defaults to the Jenkins host Ollama service.')
        string(name: 'TEST_QDRANT_API_KEY_CREDENTIAL_ID', defaultValue: '', description: 'Optional Jenkins Secret Text credential ID for the CI Qdrant API key.')

        string(name: 'DEPLOY_HOST', defaultValue: '', description: 'EC2 public DNS name or IP.')
        string(name: 'DEPLOY_USER', defaultValue: '', description: 'SSH user on EC2.')
        string(name: 'DEPLOY_PATH', defaultValue: '', description: 'Persistent absolute directory on EC2 for the Compose deployment and uploads.')
        string(name: 'REMOTE_ENV_FILE', defaultValue: '', description: 'Absolute path on EC2 to the existing backend runtime env file; this file is never copied or overwritten.')
        string(name: 'COMPOSE_PROJECT_NAME', defaultValue: '', description: 'Existing Compose project name on EC2, or a chosen stable name for a new deployment.')
        string(name: 'MONGODB_VOLUME_NAME', defaultValue: '', description: 'Existing MongoDB Docker volume name, or a stable new volume name.')
        string(name: 'QDRANT_VOLUME_NAME', defaultValue: '', description: 'Existing Qdrant Docker volume name, or a stable new volume name.')
        string(name: 'PUBLIC_BIND_ADDRESS', defaultValue: '0.0.0.0', description: 'EC2 bind address for the application ports; restrict inbound access in the AWS security group.')
        string(name: 'BACKEND_PORT', defaultValue: '8000', description: 'EC2 host port for the API (existing backend port is 8000).')
        string(name: 'ADMIN_PORT', defaultValue: '5173', description: 'EC2 host port for the admin portal (documented dev port is 5173).')
        string(name: 'USERS_PORT', defaultValue: '5174', description: 'EC2 host port for the users portal (documented dev port is 5174).')
        string(name: 'DEPLOY_OLLAMA_BASE_URL', defaultValue: 'http://host.docker.internal:11434', description: 'Ollama URL reachable from the backend container on EC2.')
    }

    environment {
        SONARQUBE_SERVER = 'SonarQube'
        PIP_NO_CACHE_DIR = '1'
        PIP_RETRIES = '10'
        PIP_TIMEOUT = '120'
        PIP_RESUME_RETRIES = '0'
        TMPDIR = '/mnt/sonar-data/tmp'
        NPM_CACHE_DIR = '/mnt/sonar-data/npm-cache'
        TRIVY_CACHE_DIR = '/mnt/sonar-data/trivy-cache'
    }

    stages {
        stage('Checkout') {
            options {
                timeout(time: 10, unit: 'MINUTES')
            }
            steps {
                sh '''
                    set -eu
                    if [ ! -d /mnt/sonar-data ]; then
                        echo "Required workspace mount /mnt/sonar-data is not available." >&2
                        exit 1
                    fi
                    data_mount=$(df -Pm /mnt/sonar-data | awk 'NR == 2 {print $6}')
                    workspace_mount=$(df -Pm "$WORKSPACE" | awk 'NR == 2 {print $6}')
                    if [ "$data_mount" != "/mnt/sonar-data" ] || [ "$workspace_mount" != "/mnt/sonar-data" ]; then
                        echo "Jenkins workspace and CI caches must use the dedicated /mnt/sonar-data mount (mounts: data=$data_mount, workspace=$workspace_mount)." >&2
                        exit 1
                    fi
                    mkdir -p "$TMPDIR" "$NPM_CACHE_DIR" "$TRIVY_CACHE_DIR"
                '''
                deleteDir()
                checkout scm
                withCredentials([usernamePassword(
                    credentialsId: 'dockerhub-credentials',
                    usernameVariable: 'DOCKERHUB_USER',
                    passwordVariable: 'DOCKERHUB_TOKEN'
                )]) {
                    script {
                        def dockerNamespace = (params.DOCKERHUB_NAMESPACE?.trim() ?: env.DOCKERHUB_USER?.trim())?.toLowerCase(Locale.ROOT)
                        if (!(dockerNamespace ==~ /[a-z0-9][a-z0-9_-]*/)) {
                            error('Set DOCKERHUB_NAMESPACE to a valid Docker Hub username or organization, or configure the dockerhub-credentials username.')
                        }
                        if (!(params.BACKEND_PUBLIC_URL ==~ /https?:\/\/[^\/\s]+/)) {
                            error('Set BACKEND_PUBLIC_URL to a browser-reachable http(s) URL without a path or trailing slash.')
                        }
                        env.IMAGE_TAG = sh(script: 'git rev-parse --short=12 HEAD', returnStdout: true).trim()
                        def sourceBranch = env.BRANCH_NAME ?: (env.GIT_BRANCH ?: '').replaceFirst(/^origin\//, '')
                        env.IS_MAIN_BRANCH = sourceBranch == 'main' ? 'true' : 'false'
                        env.DOCKERHUB_NAMESPACE = dockerNamespace
                        env.BACKEND_IMAGE = "${dockerNamespace}/nmit-colloquium-backend"
                        env.ADMIN_IMAGE = "${dockerNamespace}/nmit-colloquium-admin"
                        env.USERS_IMAGE = "${dockerNamespace}/nmit-colloquium-users"
                        echo "Checked out ${env.IMAGE_TAG} from ${sourceBranch ?: 'the configured SCM branch'}."
                    }
                }
            }
        }

        stage('Dependency Installation') {
            options {
                timeout(time: 45, unit: 'MINUTES')
            }
            steps {
                sh '''
                    set -eu
                    env | grep -E '^(PIP_RETRIES|PIP_TIMEOUT|PIP_RESUME_RETRIES|PIP_NO_CACHE_DIR|TMPDIR|NPM_CACHE_DIR)=' | sort
                    echo "Checking available disk space..."
                    df -h "$WORKSPACE" "$TMPDIR" "$NPM_CACHE_DIR" /mnt/sonar-data
                    echo "Current Docker storage usage:"
                    docker system df
                    min_free_mb=4096
                    available_mb=$(df -Pm /mnt/sonar-data | awk 'NR == 2 {print $4}')
                    if [ "$available_mb" -lt "$min_free_mb" ]; then
                        echo "Insufficient disk space on /mnt/sonar-data: ${available_mb} MiB available; at least ${min_free_mb} MiB is required before installing CI dependencies." >&2
                        exit 1
                    fi
                    echo "Checking Python and Node versions..."
                    python3 -c 'import sys; assert sys.version_info >= (3, 10), sys.version'
                    node --version
                    npm --version
                    echo "Creating Python virtual environment..."
                    python3 -m venv .venv-ci
                    echo "Upgrading pip..."
                    .venv-ci/bin/python -m pip install --no-cache-dir --retries "$PIP_RETRIES" --timeout "$PIP_TIMEOUT" --upgrade pip
                    echo "Downloading SymPy wheel with curl..."
                    sympy_dir="$(mktemp -d "$TMPDIR/sympy-1.14.0.XXXXXX")"
                    sympy_wheel="$sympy_dir/sympy-1.14.0-py3-none-any.whl"
                    trap 'rm -f "$sympy_wheel"; rmdir "$sympy_dir" 2>/dev/null || true' EXIT
                    curl -fL --retry 5 -o "$sympy_wheel" https://files.pythonhosted.org/packages/a2/09/77d55d46fd61b4a135c444fc97158ef34a095e5681d0a6c10b75bf356191/sympy-1.14.0-py3-none-any.whl
                    echo "Installing SymPy from the downloaded wheel..."
                    .venv-ci/bin/python -m pip install "$sympy_wheel"
                    rm -f "$sympy_wheel"
                    rmdir "$sympy_dir"
                    trap - EXIT
                    echo "Installing backend dependencies..."
                    .venv-ci/bin/python -m pip install --no-cache-dir --retries "$PIP_RETRIES" --timeout "$PIP_TIMEOUT" -r backend/requirements.txt bcrypt
                    echo "Installing Admin frontend dependencies..."
                    npm --prefix frontend/admin --cache "$NPM_CACHE_DIR" ci --fetch-retries=5 --fetch-timeout=120000
                    echo "Installing Users frontend dependencies..."
                    npm --prefix frontend/users --cache "$NPM_CACHE_DIR" ci --fetch-retries=5 --fetch-timeout=120000
                    echo "Dependency installation completed."
                    df -h "$WORKSPACE" "$TMPDIR" "$NPM_CACHE_DIR" /mnt/sonar-data
                    available_mb=$(df -Pm /mnt/sonar-data | awk 'NR == 2 {print $4}')
                    if [ "$available_mb" -lt "$min_free_mb" ]; then
                        echo "Dependency installation left only ${available_mb} MiB free on /mnt/sonar-data; at least ${min_free_mb} MiB is required for analysis and Docker builds." >&2
                        exit 1
                    fi
                '''
            }
        }

        stage('Build and Test') {
            options {
                timeout(time: 45, unit: 'MINUTES')
            }
            steps {
                sh '''
                    set -eu
                    sonarqube_state="$(docker inspect -f '{{.State.Running}}' sonarqube)"
                    if [ "$sonarqube_state" = "true" ]; then
                        docker stop sonarqube >/dev/null
                    fi
                '''
                sh '''
                    set +e
                    mkdir -p reports
                    npm --prefix frontend/admin run lint
                    admin_lint=$?
                    npm --prefix frontend/admin run build
                    admin_build=$?
                    npm --prefix frontend/users run lint
                    users_lint=$?
                    npm --prefix frontend/users run build
                    users_build=$?
                    status=0
                    for result in "$admin_lint" "$admin_build" "$users_lint" "$users_build"; do
                        if [ "$result" -ne 0 ]; then status=1; fi
                    done
                    if [ "$admin_build" -eq 0 ] && [ "$users_build" -eq 0 ]; then
                        if ! node scripts/configure-frontend-assets.mjs "$BACKEND_PUBLIC_URL" frontend/admin/dist frontend/users/dist; then
                            status=1
                        fi
                    fi
                    echo "$status" > reports/frontend-status
                '''
                script {
                    // Tests insert fixed IDs, so keep MongoDB and Qdrant data isolated from production.
                    if (!(params.TEST_MONGODB_DATABASE.toLowerCase().endsWith('_ci') ||
                          params.TEST_MONGODB_DATABASE.toLowerCase().endsWith('_test'))) {
                        error('TEST_MONGODB_DATABASE must be a dedicated database ending in _CI or _test.')
                    }
                    def testQdrantUrl = params.TEST_QDRANT_URL?.trim() ?: 'http://127.0.0.1:6333'
                    def testOllamaBaseUrl = params.TEST_OLLAMA_BASE_URL?.trim() ?: 'http://127.0.0.1:11434'
                    if (!params.TEST_QDRANT_COLLECTION.toLowerCase().endsWith('_ci') &&
                        !params.TEST_QDRANT_COLLECTION.toLowerCase().endsWith('_test')) {
                        error('TEST_QDRANT_COLLECTION must be an isolated collection ending in _CI or _test.')
                    }

                    def testEnvironment = [
                            'CI_USE_MONGOMOCK=true',
                            'MONGODB_URI=mongodb://127.0.0.1:27017',
                            "TEST_MONGODB_DATABASE=${params.TEST_MONGODB_DATABASE}",
                            "TEST_QDRANT_URL=${testQdrantUrl}",
                            "TEST_QDRANT_COLLECTION=${params.TEST_QDRANT_COLLECTION}",
                            "TEST_OLLAMA_BASE_URL=${testOllamaBaseUrl}"
                    ]
                    def runBackendTests = {
                        withEnv(testEnvironment) {
                            sh '''
                                set -eu
                                set +x
                                qdrant_started=0
                                ollama_started=0
                                cleanup_test_services() {
                                    cleanup_status=0
                                    if [ "$ollama_started" -eq 1 ] && ! sudo -n systemctl stop ollama; then
                                        echo "Failed to stop Ollama after backend tests." >&2
                                        cleanup_status=1
                                    fi
                                    if [ "$qdrant_started" -eq 1 ] && ! docker stop ci-qdrant >/dev/null; then
                                        echo "Failed to stop ci-qdrant after backend tests." >&2
                                        cleanup_status=1
                                    fi
                                    return "$cleanup_status"
                                }
                                trap cleanup_test_services EXIT

                                export MONGODB_DATABASE="$TEST_MONGODB_DATABASE"
                                export QDRANT_URL="$TEST_QDRANT_URL"
                                export QDRANT_COLLECTION="$TEST_QDRANT_COLLECTION"
                                export QDRANT_API_KEY="${TEST_QDRANT_API_KEY:-}"
                                export OLLAMA_BASE_URL="$TEST_OLLAMA_BASE_URL"

                                docker start ci-qdrant >/dev/null
                                qdrant_started=1
                                ollama_started=1
                                sudo -n systemctl start ollama

                                wait_for_http() {
                                    service_name="$1"
                                    service_url="$2"
                                    auth_header="$3"
                                    attempt=0
                                    while [ "$attempt" -lt 30 ]; do
                                        if [ -n "$auth_header" ]; then
                                            if curl -fsS -H "$auth_header" "$service_url" >/dev/null 2>&1; then return 0; fi
                                        elif curl -fsS "$service_url" >/dev/null 2>&1; then
                                            return 0
                                        fi
                                        attempt=$((attempt + 1))
                                        sleep 2
                                    done
                                    echo "Timed out waiting for $service_name at its configured endpoint." >&2
                                    return 1
                                }
                                qdrant_auth_header=''
                                if [ -n "${TEST_QDRANT_API_KEY:-}" ]; then
                                    qdrant_auth_header="api-key: $TEST_QDRANT_API_KEY"
                                fi
                                wait_for_http 'Qdrant' "$TEST_QDRANT_URL" "$qdrant_auth_header"
                                wait_for_http 'Ollama' "${TEST_OLLAMA_BASE_URL%/}/api/tags" ''

                                set +e
                                .venv-ci/bin/python -m pytest -c backend/pytest.ini backend/tests --junitxml=reports/backend-junit.xml
                                result=$?
                                echo "$result" > reports/backend-status
                                set -e
                            '''
                        }
                    }
                    if (params.TEST_QDRANT_API_KEY_CREDENTIAL_ID?.trim()) {
                        withCredentials([string(
                            credentialsId: params.TEST_QDRANT_API_KEY_CREDENTIAL_ID.trim(),
                            variable: 'TEST_QDRANT_API_KEY'
                        )]) {
                            runBackendTests()
                        }
                    } else {
                        runBackendTests()
                    }
                    if (readFile('reports/frontend-status').trim() != '0') {
                        error('One or more frontend lint/build commands failed.')
                    }
                    if (readFile('reports/backend-status').trim() != '0') {
                        error('The backend automated test suite failed.')
                    }
                }
            }
        }

        stage('SonarQube Analysis') {
            options {
                timeout(time: 50, unit: 'MINUTES')
            }
            steps {
                script {
                    sh '''
                        set -eu
                        docker start sonarqube >/dev/null
                        attempt=0
                        ready=0
                        while [ "$attempt" -lt 120 ]; do
                            if curl -fsS http://127.0.0.1:9000/api/system/status 2>/dev/null |
                                grep -Eq '"status"[[:space:]]*:[[:space:]]*"UP"'; then
                                ready=1
                                break
                            fi
                            attempt=$((attempt + 1))
                            sleep 5
                        done
                        if [ "$ready" -ne 1 ]; then
                            echo "SonarQube did not report UP within 10 minutes." >&2
                            docker logs --tail 100 sonarqube || true
                            exit 1
                        fi
                    '''
                    def scannerHome = tool 'SonarScanner'
                    withSonarQubeEnv(env.SONARQUBE_SERVER) {
                        withEnv([
                            "PATH+SONAR=${scannerHome}/bin",
                            'SONAR_SCANNER_JAVA_OPTS=-Xmx384m',
                            'SONAR_SCANNER_OPTS=-Xmx384m'
                        ]) {
                            sh 'sonar-scanner -Dsonar.projectKey="$SONAR_PROJECT_KEY" -Dsonar.scanner.socketTimeout=300'
                        }
                    }
                }
            }
            post {
                always {
                    sh '''
                        set -eu
                        sonarqube_state="$(docker inspect -f '{{.State.Running}}' sonarqube)"
                        if [ "$sonarqube_state" = "true" ]; then
                            docker stop sonarqube >/dev/null
                        fi
                    '''
                }
            }
        }

        stage('Trivy Security Scan') {
            options {
                timeout(time: 30, unit: 'MINUTES')
            }
            steps {
                script {
                    if (!(params.TRIVY_SEVERITY ==~ /(?i)(UNKNOWN|LOW|MEDIUM|HIGH|CRITICAL)(,(UNKNOWN|LOW|MEDIUM|HIGH|CRITICAL))*/)) {
                        error('TRIVY_SEVERITY must be a comma-separated list of UNKNOWN, LOW, MEDIUM, HIGH, or CRITICAL.')
                    }
                    if (params.TRIVY_EXIT_CODE != '1') {
                        error('TRIVY_EXIT_CODE must be 1 so policy findings cannot be silently allowed.')
                    }
                    env.TRIVY_SEVERITY = params.TRIVY_SEVERITY.toUpperCase()
                    sh '''
                        set -eu
                        sonarqube_state="$(docker inspect -f '{{.State.Running}}' sonarqube)"
                        if [ "$sonarqube_state" = "true" ]; then
                            docker stop sonarqube >/dev/null
                        fi
                        mkdir -p reports
                        if [ ! -d /mnt/sonar-data ]; then
                            echo "Required Trivy cache mount /mnt/sonar-data is not available." >&2
                            exit 1
                        fi
                        cache_mount=$(df -Pm /mnt/sonar-data | awk 'NR == 2 {print $6}')
                        if [ "$cache_mount" != "/mnt/sonar-data" ]; then
                            echo "Trivy cache path is not on its dedicated /mnt/sonar-data mount (found: $cache_mount)." >&2
                            exit 1
                        fi
                        mkdir -p "$TRIVY_CACHE_DIR"
                        echo "Disk space before Trivy scan:"
                        df -h "$WORKSPACE" /mnt/sonar-data
                        available_mb=$(df -Pm /mnt/sonar-data | awk 'NR == 2 {print $4}')
                        if [ "$available_mb" -lt 1024 ]; then
                            echo "Insufficient space for the Trivy cache: ${available_mb} MiB available on /mnt/sonar-data; at least 1024 MiB is required." >&2
                            exit 1
                        fi
                        scan_report() {
                            scanner="$1"
                            target="$2"
                            report_name="$3"
                            shift 3
                            json_report="reports/${report_name}.json"
                            text_report="reports/${report_name}.txt"
                            json_status=0
                            trivy "$scanner" --cache-dir "$TRIVY_CACHE_DIR" "$@" --severity "$TRIVY_SEVERITY" --exit-code 0 --format json --output "$json_report" "$target" || json_status=$?
                            if [ "$json_status" -ne 0 ]; then
                                echo "Trivy JSON scan failed for $target (exit status $json_status)." >&2
                                return "$json_status"
                            fi
                            table_status=0
                            trivy "$scanner" --cache-dir "$TRIVY_CACHE_DIR" "$@" --severity "$TRIVY_SEVERITY" --exit-code "$TRIVY_EXIT_CODE" --format table --output "$text_report" "$target" || table_status=$?
                            if [ "$table_status" -ne 0 ]; then
                                echo "Trivy table scan failed or found policy violations for $target (exit status $table_status)." >&2
                                return "$table_status"
                            fi
                            return 0
                        }
                        scan_report fs . trivy-fs \
                            --scanners vuln,misconfig,secret \
                            --skip-dirs .git \
                            --skip-dirs .venv-ci \
                            --skip-dirs .venv \
                            --skip-dirs venv \
                            --skip-dirs node_modules \
                            --skip-dirs backend/qdrant_storage \
                            --skip-dirs backend/uploads \
                            --skip-dirs backend/.pytest_cache \
                            --skip-dirs frontend/admin/dist \
                            --skip-dirs frontend/users/dist \
                            --skip-dirs frontend/admin/build \
                            --skip-dirs frontend/users/build \
                            --skip-dirs reports
                    '''
                }
            }
        }

        stage('Docker Build') {
            options {
                timeout(time: 45, unit: 'MINUTES')
            }
            steps {
                // Frontend API URLs are rewritten only in bundled assets; repository source remains unchanged.
                sh '''
                    set -eu
                    sonarqube_state="$(docker inspect -f '{{.State.Running}}' sonarqube)"
                    if [ "$sonarqube_state" = "true" ]; then
                        docker stop sonarqube >/dev/null
                    fi
                    mkdir -p reports
                    docker_root="$(docker info --format '{{.DockerRootDir}}')"
                    if [ -z "$docker_root" ] || [ ! -d "$docker_root" ]; then
                        echo "Could not determine Docker's data root for a safe disk-space check." >&2
                        exit 1
                    fi
                    min_free_mb=4096
                    available_mb=$(df -Pm "$docker_root" | awk 'NR == 2 {print $4}')
                    if [ "$available_mb" -lt "$min_free_mb" ]; then
                        echo "Insufficient disk space for Docker builds: ${available_mb} MiB available on $docker_root; at least ${min_free_mb} MiB is required." >&2
                        df -h "$WORKSPACE" "$docker_root" /mnt/sonar-data
                        docker system df || true
                        exit 1
                    fi
                    echo "Docker build working directory:"
                    pwd
                    ls -la
                    APP_DIR="$WORKSPACE"
                    if [ ! -f "$APP_DIR/backend/Dockerfile" ]; then
                        dockerfile_path=$(find "$WORKSPACE" -maxdepth 5 -type f -path '*/backend/Dockerfile' -print -quit)
                        if [ -z "$dockerfile_path" ]; then
                            echo "Could not find backend/Dockerfile under the Jenkins workspace: $WORKSPACE" >&2
                            exit 1
                        fi
                        APP_DIR="${dockerfile_path%/backend/Dockerfile}"
                    fi
                    if [ ! -f "$APP_DIR/frontend/admin/Dockerfile" ] || [ ! -f "$APP_DIR/frontend/users/Dockerfile" ]; then
                        echo "Resolved application directory is missing a frontend Dockerfile: $APP_DIR" >&2
                        exit 1
                    fi
                    echo "Resolved application directory: $APP_DIR"
                    echo "Docker storage usage before build:"
                    df -h "$WORKSPACE" "$docker_root" /mnt/sonar-data
                    docker system df
                    docker build -f "$APP_DIR/backend/Dockerfile" -t "$BACKEND_IMAGE:$IMAGE_TAG" "$APP_DIR/backend"
                    docker build -f "$APP_DIR/frontend/admin/Dockerfile" -t "$ADMIN_IMAGE:$IMAGE_TAG" "$APP_DIR/frontend/admin"
                    docker build -f "$APP_DIR/frontend/users/Dockerfile" -t "$USERS_IMAGE:$IMAGE_TAG" "$APP_DIR/frontend/users"

                    scan_report() {
                        target="$1"
                        report_name="$2"
                        json_status=0
                        trivy image --cache-dir "$TRIVY_CACHE_DIR" --scanners vuln --severity "$TRIVY_SEVERITY" --exit-code 0 --format json --output "reports/${report_name}.json" "$target" || json_status=$?
                        if [ "$json_status" -ne 0 ]; then
                            echo "Trivy JSON image scan failed for $target (exit status $json_status)." >&2
                            return "$json_status"
                        fi
                        table_status=0
                        trivy image --cache-dir "$TRIVY_CACHE_DIR" --scanners vuln --severity "$TRIVY_SEVERITY" --exit-code "$TRIVY_EXIT_CODE" --format table --output "reports/${report_name}.txt" "$target" || table_status=$?
                        if [ "$table_status" -ne 0 ]; then
                            echo "Trivy table image scan failed or found policy violations for $target (exit status $table_status)." >&2
                            return "$table_status"
                        fi
                        return 0
                    }
                    image_scan_status=0
                    for image in "$BACKEND_IMAGE:$IMAGE_TAG" "$ADMIN_IMAGE:$IMAGE_TAG" "$USERS_IMAGE:$IMAGE_TAG"; do
                        report_name=$(printf '%s' "$image" | tr '/:' '__')
                        if ! scan_report "$image" "trivy-image-$report_name"; then
                            image_scan_status=1
                        fi
                    done
                    echo "Docker storage usage after build and image scans:"
                    docker system df
                    df -h "$WORKSPACE" "$docker_root" /mnt/sonar-data
                    if [ "$image_scan_status" -ne 0 ]; then
                        echo "At least one Docker image failed the Trivy HIGH/CRITICAL policy or report generation." >&2
                        exit 1
                    fi
                '''
            }
        }

        stage('Docker Hub Push') {
            options {
                timeout(time: 20, unit: 'MINUTES')
            }
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'dockerhub-credentials',
                    usernameVariable: 'DOCKERHUB_USER',
                    passwordVariable: 'DOCKERHUB_TOKEN'
                )]) {
                    sh '''
                        set -eu
                        set +x
                        trap 'docker logout >/dev/null 2>&1 || true' EXIT
                        printf '%s' "$DOCKERHUB_TOKEN" | docker login --username "$DOCKERHUB_USER" --password-stdin
                        docker push "$BACKEND_IMAGE:$IMAGE_TAG"
                        docker push "$ADMIN_IMAGE:$IMAGE_TAG"
                        docker push "$USERS_IMAGE:$IMAGE_TAG"

                        # Only main advances mutable tags; all branches publish immutable commit tags.
                        if [ "$IS_MAIN_BRANCH" = "true" ]; then
                            for image in "$BACKEND_IMAGE" "$ADMIN_IMAGE" "$USERS_IMAGE"; do
                                docker tag "$image:$IMAGE_TAG" "$image:latest"
                                docker push "$image:latest"
                            done
                        fi
                        docker logout
                    '''
                }
            }
        }

        stage('Deploy to AWS EC2') {
            options {
                timeout(time: 30, unit: 'MINUTES')
            }
            when {
                expression { env.IS_MAIN_BRANCH == 'true' }
            }
            steps {
                script {
                    def requiredValues = [
                        DEPLOY_HOST: params.DEPLOY_HOST,
                        DEPLOY_USER: params.DEPLOY_USER,
                        DEPLOY_PATH: params.DEPLOY_PATH,
                        REMOTE_ENV_FILE: params.REMOTE_ENV_FILE,
                        COMPOSE_PROJECT_NAME: params.COMPOSE_PROJECT_NAME,
                        MONGODB_VOLUME_NAME: params.MONGODB_VOLUME_NAME,
                        QDRANT_VOLUME_NAME: params.QDRANT_VOLUME_NAME
                    ]
                    def missingValues = requiredValues.findAll { key, value -> !value?.trim() }.keySet()
                    if (missingValues) {
                        error("Configure these deployment values before deploying: ${missingValues.join(', ')}.")
                    }
                    if (!(params.DEPLOY_HOST ==~ /[A-Za-z0-9.-]+/) ||
                        !(params.DEPLOY_USER ==~ /[A-Za-z_][A-Za-z0-9_-]*/) ||
                        !(params.DEPLOY_PATH ==~ /\/[A-Za-z0-9_.\/-]+/) ||
                        !(params.REMOTE_ENV_FILE ==~ /\/[A-Za-z0-9_.\/-]+/) ||
                        !(params.COMPOSE_PROJECT_NAME ==~ /[a-z0-9][a-z0-9_-]*/) ||
                        !(params.MONGODB_VOLUME_NAME ==~ /[A-Za-z0-9][A-Za-z0-9_.-]*/) ||
                        !(params.QDRANT_VOLUME_NAME ==~ /[A-Za-z0-9][A-Za-z0-9_.-]*/)) {
                        error('One or more EC2 paths, host, Compose project, or volume names contain unsupported characters.')
                    }
                    ['BACKEND_PORT': params.BACKEND_PORT, 'ADMIN_PORT': params.ADMIN_PORT, 'USERS_PORT': params.USERS_PORT].each { name, port ->
                        if (!(port ==~ /[0-9]{1,5}/) || port.toInteger() < 1 || port.toInteger() > 65535) {
                            error("${name} must be a valid TCP port.")
                        }
                    }
                    if (!(params.PUBLIC_BIND_ADDRESS ==~ /[A-Za-z0-9.:]+/)) {
                        error('PUBLIC_BIND_ADDRESS contains unsupported characters.')
                    }
                    if (!(params.DEPLOY_OLLAMA_BASE_URL ==~ /https?:\/\/[^\/\s]+/)) {
                        error('DEPLOY_OLLAMA_BASE_URL must be an absolute http(s) URL without a path.')
                    }

                    withCredentials([usernamePassword(
                        credentialsId: 'dockerhub-credentials',
                        usernameVariable: 'DOCKERHUB_USER',
                        passwordVariable: 'DOCKERHUB_TOKEN'
                    )]) {
                        sshagent(credentials: ['app-server-ssh-key']) {
                            withEnv([
                                "DEPLOY_HOST=${params.DEPLOY_HOST}",
                                "DEPLOY_USER=${params.DEPLOY_USER}",
                                "DEPLOY_PATH=${params.DEPLOY_PATH}",
                                "REMOTE_ENV_FILE=${params.REMOTE_ENV_FILE}",
                                "COMPOSE_PROJECT_NAME=${params.COMPOSE_PROJECT_NAME}",
                                "MONGODB_VOLUME_NAME=${params.MONGODB_VOLUME_NAME}",
                                "QDRANT_VOLUME_NAME=${params.QDRANT_VOLUME_NAME}",
                                "PUBLIC_BIND_ADDRESS=${params.PUBLIC_BIND_ADDRESS}",
                                "BACKEND_PORT=${params.BACKEND_PORT}",
                                "ADMIN_PORT=${params.ADMIN_PORT}",
                                "USERS_PORT=${params.USERS_PORT}",
                                "DEPLOY_OLLAMA_BASE_URL=${params.DEPLOY_OLLAMA_BASE_URL}"
                            ]) {
                                sh 'mkdir -p reports'
                                def remoteDeployScript = '''#!/usr/bin/env bash
set -euo pipefail
cd "$DEPLOY_PATH"
source .jenkins-deploy.env
test -r "$APP_RUNTIME_ENV_FILE"
trap 'docker logout >/dev/null 2>&1 || true' EXIT

# Update services in place; never run Compose down or remove named volumes.
compose=(docker compose --project-name "$COMPOSE_PROJECT_NAME" --env-file "$APP_RUNTIME_ENV_FILE" --env-file .jenkins-deploy.env -f docker-compose.deploy.yml)
"${compose[@]}" config --quiet

old_backend=$(docker inspect --format '{{.Config.Image}}' nmit_colloquium_backend 2>/dev/null || true)
old_admin=$(docker inspect --format '{{.Config.Image}}' nmit_colloquium_admin 2>/dev/null || true)
old_users=$(docker inspect --format '{{.Config.Image}}' nmit_colloquium_users 2>/dev/null || true)

"${compose[@]}" up -d mongodb qdrant
"${compose[@]}" pull backend admin users
if ! "${compose[@]}" up -d --no-deps backend admin users; then
    echo "Application container update failed."
    if [ -n "$old_backend" ]; then
        env BACKEND_IMAGE="$old_backend" ADMIN_IMAGE="${old_admin:-$ADMIN_IMAGE}" USERS_IMAGE="${old_users:-$USERS_IMAGE}" "${compose[@]}" up -d --no-deps backend admin users || true
    fi
    exit 1
fi

healthy=0
for attempt in $(seq 1 24); do
    if "${compose[@]}" exec -T backend python -c 'import json, urllib.request; data=json.load(urllib.request.urlopen("http://127.0.0.1:8000/health", timeout=5)); assert data.get("status") == "healthy"' >/dev/null 2>&1 &&
       "${compose[@]}" exec -T admin wget -q -O /dev/null http://127.0.0.1/ &&
       "${compose[@]}" exec -T users wget -q -O /dev/null http://127.0.0.1/; then
        healthy=1
        break
    fi
    sleep 5
done

if [ "$healthy" -ne 1 ]; then
    echo "Post-deployment health check failed; restoring previous application images where available."
    if [ -n "$old_backend" ]; then
        env BACKEND_IMAGE="$old_backend" ADMIN_IMAGE="${old_admin:-$ADMIN_IMAGE}" USERS_IMAGE="${old_users:-$USERS_IMAGE}" "${compose[@]}" up -d --no-deps backend admin users || true
    fi
    "${compose[@]}" logs --tail=100 backend admin users || true
    exit 1
fi
echo "Backend and both frontend containers are healthy."
'''
                                writeFile file: 'reports/deploy-remote.sh', text: remoteDeployScript
                                sh '''
                                    set -eu
                                    set +x
                                    mkdir -p reports
                                    : > reports/deploy.env
                                    echo "BACKEND_IMAGE=$BACKEND_IMAGE:$IMAGE_TAG" >> reports/deploy.env
                                    echo "ADMIN_IMAGE=$ADMIN_IMAGE:$IMAGE_TAG" >> reports/deploy.env
                                    echo "USERS_IMAGE=$USERS_IMAGE:$IMAGE_TAG" >> reports/deploy.env
                                    echo "APP_RUNTIME_ENV_FILE=$REMOTE_ENV_FILE" >> reports/deploy.env
                                    echo "COMPOSE_PROJECT_NAME=$COMPOSE_PROJECT_NAME" >> reports/deploy.env
                                    echo "MONGODB_VOLUME_NAME=$MONGODB_VOLUME_NAME" >> reports/deploy.env
                                    echo "QDRANT_VOLUME_NAME=$QDRANT_VOLUME_NAME" >> reports/deploy.env
                                    echo "PUBLIC_BIND_ADDRESS=$PUBLIC_BIND_ADDRESS" >> reports/deploy.env
                                    echo "BACKEND_PORT=$BACKEND_PORT" >> reports/deploy.env
                                    echo "ADMIN_PORT=$ADMIN_PORT" >> reports/deploy.env
                                    echo "USERS_PORT=$USERS_PORT" >> reports/deploy.env
                                    echo "OLLAMA_BASE_URL=$DEPLOY_OLLAMA_BASE_URL" >> reports/deploy.env

                                    ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$DEPLOY_USER@$DEPLOY_HOST" "mkdir -p '$DEPLOY_PATH/uploads'"
                                    scp -o BatchMode=yes -o StrictHostKeyChecking=yes docker-compose.deploy.yml "$DEPLOY_USER@$DEPLOY_HOST:$DEPLOY_PATH/docker-compose.deploy.yml.tmp"
                                    scp -o BatchMode=yes -o StrictHostKeyChecking=yes reports/deploy-remote.sh "$DEPLOY_USER@$DEPLOY_HOST:$DEPLOY_PATH/deploy-remote.sh.tmp"
                                    scp -o BatchMode=yes -o StrictHostKeyChecking=yes reports/deploy.env "$DEPLOY_USER@$DEPLOY_HOST:$DEPLOY_PATH/.jenkins-deploy.env.tmp"
                                    ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$DEPLOY_USER@$DEPLOY_HOST" "mv '$DEPLOY_PATH/docker-compose.deploy.yml.tmp' '$DEPLOY_PATH/docker-compose.deploy.yml' && mv '$DEPLOY_PATH/deploy-remote.sh.tmp' '$DEPLOY_PATH/deploy-remote.sh' && mv '$DEPLOY_PATH/.jenkins-deploy.env.tmp' '$DEPLOY_PATH/.jenkins-deploy.env'"

                                    printf '%s' "$DOCKERHUB_TOKEN" | ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$DEPLOY_USER@$DEPLOY_HOST" "docker login --username '$DOCKERHUB_USER' --password-stdin"
                                    ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$DEPLOY_USER@$DEPLOY_HOST" "DEPLOY_PATH='$DEPLOY_PATH' bash -s" < reports/deploy-remote.sh
                                '''
                            }
                        }
                    }
                }
            }
        }

        stage('Post-Build') {
            options {
                timeout(time: 5, unit: 'MINUTES')
            }
            steps {
                echo 'Build stages completed. Reports are archived in the post-build actions.'
            }
        }
    }

    post {
        always {
            junit testResults: 'reports/backend-junit.xml', allowEmptyResults: true
            archiveArtifacts artifacts: 'reports/backend-junit.xml,reports/trivy-*.json,reports/trivy-*.txt', allowEmptyArchive: true, fingerprint: true
            script {
                if (env.DOCKERHUB_NAMESPACE?.trim() && env.IMAGE_TAG?.trim()) {
                    sh '''
                        set +e
                        for image in "$DOCKERHUB_NAMESPACE/nmit-colloquium-backend:$IMAGE_TAG" "$DOCKERHUB_NAMESPACE/nmit-colloquium-admin:$IMAGE_TAG" "$DOCKERHUB_NAMESPACE/nmit-colloquium-users:$IMAGE_TAG"; do
                            docker image rm "$image" >/dev/null 2>&1 || true
                        done
                    '''
                }
            }
            deleteDir()
        }
        success {
            echo 'CI/CD pipeline completed successfully.'
        }
        failure {
            echo 'CI/CD pipeline failed. Deployment is skipped when any required stage fails.'
        }
    }
}
