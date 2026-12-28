# ACR 自动部署运行手册

本文档记录本项目已经跑通的自动部署流程，后续发布、排查 GitHub Actions、排查服务器容器时按这里操作。

## 总览

部署链路：

```text
本地 git push
  -> GitHub Actions
  -> Docker build
  -> push image 到阿里云 ACR
  -> scp docker-compose.server.yml 和 deploy.sh 到服务器
  -> ssh 登录服务器
  -> docker compose pull app
  -> docker compose up -d postgres
  -> prisma migrate deploy
  -> docker compose up -d app
```

分工：

```text
本地电脑：提交代码和 git push
GitHub：运行 Actions，构建镜像，推送 ACR，SSH 到服务器
阿里云 ACR：保存 Docker 镜像
ECS 服务器：运行 PostgreSQL、Nuxt app 和持久化数据卷
```

## 当前镜像信息

公网 registry：

```text
crpi-sf5kyimeo2wu1tfv.cn-shanghai.personal.cr.aliyuncs.com
```

命名空间：

```text
jiupan
```

镜像仓库：

```text
blog-nuxt
```

完整镜像名：

```text
crpi-sf5kyimeo2wu1tfv.cn-shanghai.personal.cr.aliyuncs.com/jiupan/blog-nuxt:latest
```

如果 ECS 和 ACR 在同一 VPC，也可以让服务器使用内网地址拉镜像：

```text
crpi-sf5kyimeo2wu1tfv-vpc.cn-shanghai.personal.cr.aliyuncs.com/jiupan/blog-nuxt:latest
```

但 GitHub Actions 不能用内网地址推送，Actions 仍应使用公网 registry。

## 相关文件

仓库内：

```text
.github/workflows/deploy.yml
docker-compose.server.yml
deploy.sh
.env.server.example
docs/deploy-acr.md
```

服务器内：

```text
/opt/blog-nuxt/.env
/opt/blog-nuxt/docker-compose.server.yml
/opt/blog-nuxt/deploy.sh
```

服务器 `.env` 不进 Git，不要提交。

## 依赖锁文件检查

当前 Docker 构建使用 Node 22 Bookworm（最低 22.22.3）。修改依赖后，还应使用 npm 10.9.2 检查锁文件兼容性。

```bash
npx --yes npm@10.9.2 ci --dry-run --ignore-scripts --no-audit --no-fund
```

已有 `node_modules` 上的构建和测试不能代替这项检查。若出现 `Missing: ... from lock file`，需用 npm 10.9.2 修复锁文件并重新检查；不要改用 `npm install` 绕过 Docker 中的 `npm ci`。

## GitHub Secrets

位置：

```text
GitHub 仓库 -> Settings -> Secrets and variables -> Actions -> Repository secrets
```

需要添加：

```text
ACR_REGISTRY=crpi-sf5kyimeo2wu1tfv.cn-shanghai.personal.cr.aliyuncs.com
ACR_NAMESPACE=jiupan
ACR_USERNAME=阿里云 ACR 登录用户名
ACR_PASSWORD=阿里云 ACR 登录密码
SERVER_HOST=服务器公网 IP
SERVER_USER=root
SERVER_SSH_KEY=服务器 SSH 私钥全文
SERVER_PORT=22
```

注意：

```text
ACR_REGISTRY 不要带 https://
ACR_REGISTRY 不要带 /jiupan/blog-nuxt
SERVER_SSH_KEY 填私钥，不是 .pub 公钥
Secrets 要加到 Repository secrets，不是 Variables
```

`SERVER_SSH_KEY` 应类似：

```text
-----BEGIN OPENSSH PRIVATE KEY-----
...
-----END OPENSSH PRIVATE KEY-----
```

## 服务器 .env

位置：

```bash
cd /opt/blog-nuxt
nano .env
```

示例：

```env
APP_IMAGE=crpi-sf5kyimeo2wu1tfv.cn-shanghai.personal.cr.aliyuncs.com/jiupan/blog-nuxt:latest

POSTGRES_DB=nuxt_blog
POSTGRES_USER=blog
POSTGRES_PASSWORD=请换成数据库强密码

DATABASE_URL="postgresql://blog:请换成数据库强密码@postgres:5432/nuxt_blog?schema=public"
NUXT_SESSION_PASSWORD="请换成至少32位随机字符串"
ADMIN_USERNAME="admin"
ADMIN_PASSWORD="请换成后台强密码"
SITE_URL="https://blog.ittx.cn"
SITE_NAME="Jiupan Blog"
```

关键规则：

```text
POSTGRES_PASSWORD 和 DATABASE_URL 里的密码必须一致
DATABASE_URL 必须使用 @postgres:5432，不能使用 @localhost:5432
SITE_NAME 有空格时必须加引号
生产环境 SITE_URL 使用正式域名，不要使用 localhost
UPLOAD_DIR 不需要写在服务器 .env，compose 已固定为 /app/uploads
```

需要启用 AI 时，在服务器 `.env` 中加入 README「AI 与知识库」章节的 `AI_*` 配置。`app` 在运行时读取这些变量，非空值覆盖对应的后台设置。修改后使用 `docker compose -f docker-compose.server.yml up -d --no-deps --force-recreate app` 重新创建应用容器。

错误示例：

```env
DATABASE_URL="postgresql://blog:blog_password@localhost:5432/nuxt_blog?schema=public"
SITE_NAME=Jiupan Blog
```

正确示例：

```env
DATABASE_URL="postgresql://blog:blog_password@postgres:5432/nuxt_blog?schema=public"
SITE_NAME="Jiupan Blog"
```

## 服务器首次准备

在 ECS 上执行：

```bash
mkdir -p /opt/blog-nuxt
cd /opt/blog-nuxt
```

创建 `/opt/blog-nuxt/.env`。

登录 ACR：

```bash
docker login --username=你的ACR用户名 crpi-sf5kyimeo2wu1tfv.cn-shanghai.personal.cr.aliyuncs.com
```

如果服务器使用内网 registry，则登录内网地址：

```bash
docker login --username=你的ACR用户名 crpi-sf5kyimeo2wu1tfv-vpc.cn-shanghai.personal.cr.aliyuncs.com
```

SSH key 准备：

```bash
ssh-keygen -t ed25519 -C "github-actions-blog-deploy" -f ~/.ssh/blog_deploy
```

把公钥内容加入服务器：

```bash
cat ~/.ssh/blog_deploy.pub
```

追加到服务器用户的 authorized_keys：

```bash
/root/.ssh/authorized_keys
```

把私钥内容填入 GitHub Secret：

```bash
cat ~/.ssh/blog_deploy
```

对应：

```text
SERVER_SSH_KEY
```

服务器 SSH 权限：

```bash
chmod 700 ~/.ssh
chmod 600 ~/.ssh/authorized_keys
```

## 日常发布

本地电脑项目目录：

```bash
git status
git add 需要提交的文件
git commit -m "提交说明"
git push origin main
```

推送后查看：

```text
GitHub 仓库 -> Actions -> Deploy
```

如果需要手动触发：

```text
Actions -> Deploy -> Run workflow
```

如果失败后已经修好配置：

```text
Actions -> 失败的 run -> Re-run failed jobs
```

## Actions 步骤说明

质量检查会在单独的 pgvector 测试库中执行空库迁移、写入演示数据、重复迁移，再构建应用并检查正常页面、旧地址跳转、404 和数据库不可用时的 503。另一套隔离测试库会从原有 33 份迁移升级，比较存量数据，并独立演练备份恢复和镜像启动。演示数据只用于测试库。生产部署串行执行，同时发布 `latest` 和提交 SHA 标签。Actions 将完整 SHA 传给 `deploy.sh`，脚本保留 `APP_IMAGE` 仓库地址并临时替换标签，不改写服务器 `.env`。手动无参数运行仍使用原配置。

Compose 把 `SITE_NAME` 和四项 `KNOWLEDGE_WORKER_*` 映射到 Nuxt 运行时配置。显式设置的 `NUXT_PUBLIC_SITE_NAME` 和 `NUXT_KNOWLEDGE_WORKER_*` 优先。修改后要重新创建应用容器。

`Checkout`：

```text
拉取仓库代码。
```

`Set up Docker Buildx`：

```text
准备 Docker 构建环境。
```

`Login to Aliyun ACR`：

```text
使用 ACR_REGISTRY、ACR_USERNAME、ACR_PASSWORD 登录阿里云 ACR。
```

`Build and push image`：

```text
执行 Dockerfile，构建镜像并推送到 ACR。
```

构建和推送步骤最多运行 15 分钟；超过上限会失败，不继续执行服务器部署。整个部署任务最多运行 40 分钟，给构建推送、文件同步及现有的 20 分钟 SSH 执行上限留出余量。服务器内应用健康检查单独限制为 120 秒。这些配置仅对使用新工作流的后续运行生效。

`Sync deploy files`：

```text
把 docker-compose.server.yml 和 deploy.sh 复制到 /opt/blog-nuxt。
```

`Deploy on server`：

```text
SSH 到服务器，执行 /opt/blog-nuxt/deploy.sh。
```

## deploy.sh 做什么

部署脚本会：

```text
1. 进入 /opt/blog-nuxt
2. 检查 .env 是否存在
3. 读取 .env
4. 检查必要变量是否为空
5. 阻止 DATABASE_URL 指向 localhost 或 127.0.0.1
6. docker compose pull app
7. docker compose up -d --no-recreate postgres
8. pg_isready 最多检查 30 次，仍未就绪则停止部署
9. 新镜像检查迁移记录，存在待执行迁移时先备份并校验
10. 为当前可用的上一版应用镜像保留本地 rollback 标签
11. 使用临时 app 容器执行 prisma migrate deploy
12. docker compose up -d --no-deps --wait --wait-timeout 120 app
13. 健康检查通过后，清理博客旧提交标签和悬空镜像
14. docker compose ps
```

生产环境迁移只用：

```bash
prisma migrate deploy
```

不要用：

```bash
prisma db push
```

## 常见错误

### IMAGE 变成 //blog-nuxt:latest

日志：

```text
env:
  IMAGE: //blog-nuxt:latest
Error: Username and password required
```

原因：

```text
GitHub Secrets 没配置，或名字填错。
```

检查：

```text
ACR_REGISTRY
ACR_NAMESPACE
ACR_USERNAME
ACR_PASSWORD
```

### npm ci lockfile 不同步

日志：

```text
npm ci can only install packages when your package.json and package-lock.json are in sync
Invalid: lock file's commander@11.1.0 does not satisfy commander@13.1.0
```

原因：

```text
package-lock.json 和 package.json 不匹配。
```

本地修复（使用与 Docker 中一致的 npm 10.9.2）：

```bash
npx --yes npm@10.9.2 install --package-lock-only --ignore-scripts
npx --yes npm@10.9.2 ci --ignore-scripts --dry-run
git add package-lock.json
git commit -m "fix package lock"
git push origin main
```

本机 npm 11 的校验通过，不代表 Docker 中 npm 10 的校验也会通过。更新依赖后应使用上面的 npm 10 命令检查，避免缺少可选 peer 依赖记录而导致构建失败。

### SSH unable to authenticate

日志：

```text
ssh: unable to authenticate, attempted methods [none publickey], no supported methods remain
```

原因：

```text
GitHub Secret SERVER_SSH_KEY 不是正确私钥，或服务器 authorized_keys 没有对应公钥。
```

检查：

```text
SERVER_HOST
SERVER_USER
SERVER_PORT
SERVER_SSH_KEY
```

本地验证：

```bash
ssh -i ~/.ssh/blog_deploy root@服务器公网IP
```

### POSTGRES 变量为空

日志：

```text
The "POSTGRES_PASSWORD" variable is not set. Defaulting to a blank string.
The "POSTGRES_DB" variable is not set. Defaulting to a blank string.
The "POSTGRES_USER" variable is not set. Defaulting to a blank string.
```

原因：

```text
服务器 /opt/blog-nuxt/.env 缺 POSTGRES_DB、POSTGRES_USER、POSTGRES_PASSWORD。
```

修复：

```env
POSTGRES_DB=nuxt_blog
POSTGRES_USER=blog
POSTGRES_PASSWORD=数据库密码
```

### Prisma P1001 localhost

日志：

```text
P1001: Can't reach database server at `localhost:5432`
```

原因：

```text
Docker 容器里的 localhost 指向 app 容器自己，不是 postgres 容器。
```

修复：

```env
DATABASE_URL="postgresql://blog:数据库密码@postgres:5432/nuxt_blog?schema=public"
```

### .env 中 Blog command not found

日志：

```text
./.env: line 12: Blog: command not found
```

原因：

```text
SITE_NAME=Jiupan Blog 没有加引号。
```

修复：

```env
SITE_NAME="Jiupan Blog"
```

### 服务器缺 /opt/blog-nuxt

日志可能出现在 scp 或 ssh 阶段。

修复：

```bash
mkdir -p /opt/blog-nuxt
```

## 服务器常用命令

### 健康检查与旧镜像清理

应用的 `/api/health` 接口会执行一次数据库查询：成功返回 `200` 和 `{"status":"ok"}`，失败返回 `503`，不输出连接信息，也不缓存结果。容器通过 Node 自带的 `fetch` 探测，无需安装 curl。

部署使用 Compose 的 `--wait`，最多等待 120 秒。启动或健康检查失败时，脚本返回失败并跳过镜像清理。服务器的 Docker Compose 需要支持 `--wait` 和 `--wait-timeout`。

每次切换版本前，为当前运行正常的应用镜像保留同仓库的 `:rollback` 本地标签。重复部署同一镜像、或者当前容器已经不健康时，不覆盖已有回滚标签。

新应用健康后，脚本只在配置的仓库中筛选带 `cn.ittx.blog.project=blog-nuxt` 标签、版本号为 40 位提交 SHA 的本地镜像。保留按镜像创建时间排列的最新 5 个提交标签，并保护当前版、上一版、回滚版及运行中或已停止容器引用的镜像。只按标签移除，不强制删除。另执行以下命令清理带项目标签的悬空镜像。

```bash
docker image prune -f --filter 'label=cn.ittx.blog.project=blog-nuxt'
```

清理失败仅输出警告。没有项目标签的历史版本、手工标签、容器和数据卷均保留。ACR 远端的提交标签仍会积累。可在仓库侧单独管理保留策略，先确认受保护的版本，再处理过期提交，不要清除 `latest`、在用版本和计划回退的版本。

### 使用上一版镜像

先暂停知识文件上传、权限修改和后台同步。确认服务器保留了目标镜像，且数据库结构与该版本兼容。在部署目录执行下列命令。

```bash
./deploy.sh --rollback
```

该命令只用本地回滚镜像。若镜像缺少文件权限标记，脚本通过目标镜像中的 Prisma 只读查询应用实际连接的数据库。有受限知识文件或查询失败时会中止切换，保留现有服务。此时应使用支持文件权限的修复镜像。不能把私有文件改成公开来绕过检查。

健康探针仅在 `/api/health` 返回 `404` 时改为验证 `/api/settings` 的业务响应，兼容尚未提供健康接口的旧版本；新接口返回 `503` 时不会降级放行。

以上命令只切换应用镜像，不回退数据库迁移。回滚前需确认旧应用兼容当前数据库结构。不要省略 `--rollback`，无参数运行会按 `.env` 拉取部署目标并运行迁移。

### 日常运维

进入部署目录：

```bash
cd /opt/blog-nuxt
```

查看容器：

```bash
docker compose -f docker-compose.server.yml ps
```

查看 app 日志：

```bash
docker compose -f docker-compose.server.yml logs app --tail=80
docker compose -f docker-compose.server.yml logs -f app
```

查看 postgres 日志：

```bash
docker compose -f docker-compose.server.yml logs postgres --tail=80
```

重启 app：

```bash
docker compose -f docker-compose.server.yml restart app
```

手动执行部署：

```bash
cd /opt/blog-nuxt
./deploy.sh
```

手动发布也请运行 `./deploy.sh`。直接调用 `prisma migrate deploy` 会绕过自动备份。

### 自动备份与存储管理

推送到 main 后沿用原有 Actions、ACR 和 SSH 发布流程。备份脚本随镜像发布，服务器无需安装数据库客户端、设置定时任务或修改已有的 `.env`。支持 `flock` 的主机会阻止两个部署脚本同时执行。

- **触发条件**　按新镜像的迁移目录和应用实际连接库的 Prisma 记录判断。无待执行迁移时跳过导出，首次建库也会先备份。读取历史失败或发现未解决的失败迁移时停止。应用回滚不执行备份或迁移。
- **目录和权限**　仅临时备份容器挂载 `/opt/blog-nuxt/.deploy-backups/`，目录权限 700，文件权限 600。归档包含完整数据库中的敏感数据，压缩文件未加密。不要把部署目录映射到公网。上传原图、知识文件和配置仍需单独备份。
- **磁盘检查**　备份前要求可用空间至少为数据库当前大小加 `BACKUP_MIN_FREE_MB`，默认额外预留 512 MiB。检查按备份目录所在文件系统计算。导出后再次检查余量。估算不包含新镜像、迁移产生的临时文件或其他进程写入。出现空间不足时先扩容或转存核对过的历史文件，再重试。
- **校验和保留**　PostgreSQL 16 客户端用 `pg_dump -Fc -Z6` 导出到临时文件，完整读取归档，计算 SHA-256，再原子改名。默认按主机、端口和库名保留最新 5 份，可在服务器 `.env` 中用 `BACKUP_KEEP` 调整到 1–100。新备份成功后才轮换同库的自动归档，并清理超过 24 小时的同类临时文件。手工备份请使用其他目录。备份检查限时 12 分钟，失败时不会执行迁移、替换应用或更新回滚标签。
- **恢复范围**　备份反映导出时的数据库快照，之后的写入需另行核对。只在隔离空库中演练恢复，禁止直接覆盖在线库。CI 使用临时数据库和构建出的镜像检查跳过、轮换、低磁盘保护、恢复和升级前后的数据。迁移间隔可能很长，同机备份也无法应对整机故障，仍需定期做下节的异地完整备份。
- **日志与缓存**　应用和数据库容器各轮转 3 个 10 MiB 的 Docker 日志文件。已有数据库容器保持运行，到维护窗口正常重建后才使用新限制。预览缓存每天检查一次，优先清理 30 天未使用的预览和 24 小时以上的临时文件，超过 512 MiB 时从最久未使用的预览开始清理。最近一小时使用的预览暂时保留。原图、知识文件、向量和 AI 业务记录不参与清理。

在服务器部署目录查看容量及校验自动归档。文件名末尾的摘要用于发现传输和存储损坏。恢复时按目标库和时间选定文件，避免误选其他库。

```bash
df -h .
du -sh .deploy-backups
docker system df
for file in .deploy-backups/blog-*.dump; do
  [ -f "$file" ] || continue
  digest=${file##*-}
  printf '%s  %s\n' "${digest%.dump}" "$file" | sha256sum -c -
done
```

### 升级前备份与恢复演练

在低流量时段暂停写入和后台同步，确认没有任务正在处理文件。用仅管理员可读的目录保存同一时间点的数据库、两个文件卷和配置。以下命令在部署目录运行，使用容器内配置的数据库名和用户名。备份目录应位于项目和数据卷之外。

```bash
set -eu
umask 077
backup=$(mktemp -d "$HOME/blog-backup.XXXXXXXX")
docker compose -f docker-compose.server.yml exec -T postgres sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$backup/blog.dump"
docker compose -f docker-compose.server.yml exec -T app tar -C /app/uploads -czf - . > "$backup/uploads.tar.gz"
docker compose -f docker-compose.server.yml exec -T app tar -C /app/data/knowledge-files -czf - . > "$backup/knowledge-files.tar.gz"
cp .env docker-compose.server.yml deploy.sh "$backup/"
docker compose -f docker-compose.server.yml images > "$backup/images.txt"
docker compose -f docker-compose.server.yml exec -T postgres pg_restore --list < "$backup/blog.dump" > "$backup/contents.txt"
tar -tzf "$backup/uploads.tar.gz" > /dev/null
tar -tzf "$backup/knowledge-files.tar.gz" > /dev/null
printf '%s\n' "$backup"
```

将备份加密后保存到独立位置。目录可读性检查不能代替恢复演练。

1. 在隔离主机上用同版本 pgvector、新空库和两个空卷进行恢复。使用新的测试密码、本地域名和会话密钥，禁用外部模型、邮件和后台 worker，禁止直接加载生产 `.env`。
2. 用 `pg_restore --exit-on-error --no-owner` 恢复到空库，把两个归档分别解压到对应的空卷。比对用户数、文章数、阅读量、评论数、文件记录数和抽样文件校验值。确认迁移历史完整后，在副本上执行 `prisma migrate deploy`，重复执行应无待处理项。已有库不运行 seed、reset 或 db push。
3. 本次基线只为没有核心表的库建表。已有库会跳过建表。知识文件新增 `readerVisible` 字段，既有文件保留登录读者可检索的范围，新文件默认仅管理员可检索。迁移若遇到锁超时，先核对事务和迁移记录，避免反复重试或手动删除历史记录。
4. 验证旧文章、登录、评论、图片、知识检索和权限后，再安排正式发布。旧版应用不识别 `readerVisible`。即使当前没有私有文件，切换到旧版前也应在反代层关闭读者的 AI 搜索及问答入口并验证限制有效。保留新增字段，待恢复支持该权限的应用后再开放入口。

危险命令：

```bash
docker compose -f docker-compose.server.yml down -v
```

`down -v` 会删除数据库和上传文件数据卷，不要在生产环境随手执行。

## 数据卷

生产数据卷：

```text
postgres-data
uploads
knowledge-files
```

含义：

```text
postgres-data：PostgreSQL 数据，含原生评论表
uploads：后台上传的图片等文件
knowledge-files：知识库上传文件
```

更新镜像不会删除数据卷。

## 安全注意

不要把这些内容发到公开渠道或提交进 Git：

```text
ACR_PASSWORD
SERVER_SSH_KEY
POSTGRES_PASSWORD
NUXT_SESSION_PASSWORD
ADMIN_PASSWORD
```

如果密码曾经泄露，处理顺序：

```text
1. 修改服务器 /opt/blog-nuxt/.env
2. 修改 GitHub Secrets 中对应值
3. 重跑 GitHub Actions 或重启 app
4. 确认旧密码不可用
```

后台密码改完后：

```bash
docker compose -f docker-compose.server.yml up -d app
```

如果后台用户密码已经写入数据库，可能还需要通过 seed、后台功能或数据库更新用户密码，具体按当前认证逻辑处理。

## 本地 Git 注意

只提交相关文件，避免把临时目录、node_modules、服务器密码提交进去。

查看状态：

```bash
git status --short
```

查看未推送提交：

```bash
git log --oneline origin/main..HEAD
```

推送：

```bash
git push origin main
```

如果 HTTPS 推送提示没有用户名，可以使用本机已配置的 GitHub 凭证，或改用 SSH remote。
