import type { ConfigContext, ExpoConfig } from 'expo/config';
import { withGradleProperties, type ConfigPlugin } from 'expo/config-plugins';

/**
 * Gradle's JVM memory. The generated android/gradle.properties caps Metaspace
 * at 512 MB, which native-heavy apps outgrow ("What went wrong: Metaspace"
 * during `eas build`). Applied on every prebuild, local or EAS.
 */
const GRADLE_JVM_ARGS = '-Xmx4096m -XX:MaxMetaspaceSize=1024m -XX:+HeapDumpOnOutOfMemoryError -Dfile.encoding=UTF-8';

const withGradleMemory: ConfigPlugin = (config) =>
  withGradleProperties(config, (mod) => {
    mod.modResults = mod.modResults.filter((item) => !(item.type === 'property' && item.key === 'org.gradle.jvmargs'));
    mod.modResults.push({ type: 'property', key: 'org.gradle.jvmargs', value: GRADLE_JVM_ARGS });
    return mod;
  });

/** Extends app.json with more memory for Gradle (see withGradleMemory). */
export default ({ config }: ConfigContext): ExpoConfig => withGradleMemory(config as ExpoConfig);
